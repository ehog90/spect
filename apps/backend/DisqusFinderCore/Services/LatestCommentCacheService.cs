using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class LatestCommentCacheService : ILatestCommentCacheService
    {
        private static readonly TimeSpan Timeout = TimeSpan.FromHours(6);
        private readonly ICommentManagerService _commentManagerService;
        private readonly IMongoDao _mongoDao;

        public LatestCommentCacheService(ICommentManagerService commentManagerService, IMongoDao mongoDao)
        {
            _commentManagerService = commentManagerService;
            _mongoDao = mongoDao;
            SavedCommentsTime = new ConcurrentDictionary<string, DateTime>();
            LatestThreads = new ConcurrentDictionary<String, Tuple<ThreadBody, DateTime>>();
            Init();
        }

        public IDictionary<String, Tuple<ThreadBody, DateTime>> LatestThreads { get; }
        private ConcurrentDictionary<string, DateTime> SavedCommentsTime { get; }


        public async void PushNewComments(CommentsAndForum commentsAndForum)
        {
            Console.WriteLine(
                $"[LatestCommentCacheService] [{commentsAndForum.WatchedForum.Name}]" +
                $" Received {commentsAndForum.Comments.Count} comments from Disqus Scheduler");
            var dupes = new List<Comment>();
            var news = new List<Comment>();
            foreach (var toCheck in commentsAndForum.Comments)
            {
                var isNew = !SavedCommentsTime.ContainsKey(toCheck.CommentBody.DisqusId);
                if (isNew)
                {
                    news.Add(toCheck);
                    AppendThreadToDictionary(toCheck);
                }
                else
                    dupes.Add(toCheck);
            }

            foreach (var comment in news) SavedCommentsTime[comment.CommentBody.DisqusId] = comment.CommentBody.Time;

            await _commentManagerService.PushNewComments(new CommentsAndForum(news, commentsAndForum.WatchedForum));
            Console.WriteLine(
                $"[LatestCommentCacheService] [{commentsAndForum.WatchedForum.Name}] Dupe checking completed for" +
                $" incoming comments from {commentsAndForum.WatchedForum.Name}: {commentsAndForum.Comments.Count}" +
                $" comments. Dupes: {dupes.Count}, New: {news.Count}");
        }

        private async void Init()
        {
            var alreadySavedCommentsCursor = await _mongoDao.GetAllCommentsCursored(Timeout);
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
            Console.WriteLine($"[LatestCommentCacheService] Pre-loaded {SavedCommentsTime.Count} comments");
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

            Console.WriteLine($"[LatestCommentCacheService] Removed {timeouted.Length} comments");
        }
    }
}