using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.Extensions.Logging;

namespace DisqusFinderCore.Services
{
    public class LatestCommentCacheService : ILatestCommentCacheService
    {
        private static readonly TimeSpan Timeout = TimeSpan.FromHours(6);
        private readonly ICommentManagerService _commentManagerService;
        private readonly IMongoDao _mongoDao;
        private readonly ILogger<LatestCommentCacheService> _logger;

        public LatestCommentCacheService(ICommentManagerService commentManagerService, IMongoDao mongoDao,
            ILogger<LatestCommentCacheService> logger)
        {
            _commentManagerService = commentManagerService;
            _mongoDao = mongoDao;
            _logger = logger;
            SavedCommentsTime = new ConcurrentDictionary<string, DateTime>();
            LatestThreads = new ConcurrentDictionary<String, Tuple<ThreadBody, DateTime>>();
            Init();
        }

        public IDictionary<String, Tuple<ThreadBody, DateTime>> LatestThreads { get; }
        private ConcurrentDictionary<string, DateTime> SavedCommentsTime { get; }


        // This is used for regular comment checking
        public async Task AddComments(CommentsAndForum commentsAndForum)
        {
            _logger.LogInformation($"[{commentsAndForum.WatchedForum.Name}]" +
                                   $" Received {commentsAndForum.Comments.Count} comments from Disqus Scheduler");
            var (news, dupes) = GetNewAndDupeComments(commentsAndForum.Comments);
            foreach (var comment in news)
            {
                AppendSavedComment(comment);
            }

            await _commentManagerService.PushDupeComments(new CommentsAndForum(dupes, commentsAndForum.WatchedForum));
            await _commentManagerService.PushNewComments(new CommentsAndForum(news, commentsAndForum.WatchedForum));
            _logger.LogInformation($"[{commentsAndForum.WatchedForum.Name}] Dupe checking completed for" +
                                   $" incoming comments from {commentsAndForum.WatchedForum.Name}: {commentsAndForum.Comments.Count}" +
                                   $" comments. Dupes: {dupes.Count}, New: {news.Count}");
        }

        //This is used for live streams
        public async Task AddComment(Comment comment, WatchedForum watchedForum)
        {
            var commentMsg = comment.CommentBody.Message.Raw.Replace(Environment.NewLine, " ");
            commentMsg = commentMsg.Length > 30 ? commentMsg.Substring(0, 30) : commentMsg;
            _logger.LogInformation($"[Streamed comment received from {watchedForum.Name} : {commentMsg}]");
            var isThisCommentNew = IsThisCommentNew(comment);
            if (isThisCommentNew)
            {
                AppendSavedComment(comment);
                await _commentManagerService.PushNewComments(new CommentsAndForum(new List<Comment> {comment},
                    watchedForum));
            }
        }

        private void AppendSavedComment(Comment comment)
        {
            SavedCommentsTime[comment.CommentBody.DisqusId] = comment.CommentBody.Time;
        }

        private bool IsThisCommentNew(Comment comment)
        {
            return !SavedCommentsTime.ContainsKey(comment.CommentBody.DisqusId);
        }

        private Tuple<List<Comment>, List<Comment>> GetNewAndDupeComments(IEnumerable<Comment> comments)
        {
            var dupes = new List<Comment>();
            var news = new List<Comment>();
            foreach (var toCheck in comments)
            {
                var isNew = IsThisCommentNew(toCheck);
                if (isNew)
                {
                    news.Add(toCheck);
                    AppendThreadToDictionary(toCheck);
                }
                else
                    dupes.Add(toCheck);
            }

            return new Tuple<List<Comment>, List<Comment>>(news, dupes);
        }

        private async void Init()
        {
            var alreadySavedCommentsCursor =
                await _mongoDao.GetAllCommentsCursoredAsync(CancellationToken.None, Timeout);
            while (await alreadySavedCommentsCursor.MoveNextAsync())
            {
                var batch = alreadySavedCommentsCursor.Current;
                foreach (var savedComment in batch)
                {
                    SavedCommentsTime[savedComment.CommentBody.DisqusId] = savedComment.CommentBody.Time;
                    AppendThreadToDictionary(savedComment);
                }
            }

            var timer = Observable.Interval(TimeSpan.FromSeconds(30));
            timer.Subscribe(OnTimerTicked);
            _logger.LogInformation($"Pre-loaded {SavedCommentsTime.Count} comments");
        }

        private void AppendThreadToDictionary(Comment comment)
        {
            LatestThreads[comment.ThreadBody.ThreadId] =
                new Tuple<ThreadBody, DateTime>(comment.ThreadBody, comment.CommentBody.Time);
        }


        private void OnTimerTicked(long obj)
        {
            var earliest = DateTime.Now.Subtract(Timeout);
            var timeouted = SavedCommentsTime.Where(x => x.Value.ToLocalTime() < earliest).ToArray();
            foreach (var savedComment in timeouted) SavedCommentsTime.TryRemove(savedComment.Key, out _);
            var timeoutedThreadInfo = LatestThreads.Where(x => x.Value.Item2.ToLocalTime() < earliest);
            foreach (var (dictKey, _) in timeoutedThreadInfo)
            {
                LatestThreads.Remove(dictKey);
            }
            
            _logger.LogInformation($"Removed {timeouted.Length} comments");
        }
    }
}