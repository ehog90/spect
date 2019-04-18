using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class LatestCommentCacheService : ILatestCommentCacheService
    {
        private static readonly TimeSpan Timeout = TimeSpan.FromHours(12);
        private readonly ICommentManagerService _commentManagerService;
        private readonly ILiveStreamService _liveStreamService;

        public LatestCommentCacheService(ICommentManagerService commentManagerService, IMongoDao mongoDao,
            ILiveStreamService liveStreamService)
        {
            _commentManagerService = commentManagerService;
            _liveStreamService = liveStreamService;
            SavedComments = new ConcurrentDictionary<string, Comment>();
            var alreadySavedComments = mongoDao.GetAllComments(Timeout);
            foreach (var savedComment in alreadySavedComments)
            {
                _liveStreamService.PushStream(savedComment.ForumId, savedComment.ThreadBody.ThreadId);
                SavedComments[savedComment.CommentBody.DisqusId] = savedComment;
            }

            var timer = Observable.Interval(TimeSpan.FromSeconds(30));
            timer.Subscribe(OnTimerTicked);
            Console.WriteLine($"[LatestCommentCacheService] Pre-loaded {SavedComments.Count} comments");
        }

        private ConcurrentDictionary<string, Comment> SavedComments { get; }

        public List<ThreadBody> LatestThreads => SavedComments.GroupBy(x => x.Value.ThreadBody.ThreadId)
            .Select(x => x.First().Value.ThreadBody).ToList();

        public async void PushNewComments(CommentsAndForum commentsAndForum)
        {
            Console.WriteLine(
                $"[LatestCommentCacheService] [{commentsAndForum.WatchedForum.Name}] Received {commentsAndForum.Comments.Count} comments from Disqus Scheduler");
            var dupes = new List<Comment>();
            var news = new List<Comment>();
            foreach (var toCheck in commentsAndForum.Comments)
            {
                var isNew = !SavedComments.ContainsKey(toCheck.CommentBody.DisqusId);
                if (isNew)
                    news.Add(toCheck);
                else
                    dupes.Add(toCheck);
            }

            foreach (var comment in news) SavedComments[comment.CommentBody.DisqusId] = comment;

            await _commentManagerService.PushNewComments(new CommentsAndForum(news, commentsAndForum.WatchedForum));
            Console.WriteLine(
                $"[LatestCommentCacheService] [{commentsAndForum.WatchedForum.Name}] Dupe checking completed for incoming comments from {commentsAndForum.WatchedForum.Name}: {commentsAndForum.Comments.Count} comments. Dupes: {dupes.Count}, New: {news.Count}");
        }


        private void OnTimerTicked(long obj)
        {
            var earliest = DateTime.Now.Subtract(Timeout);
            var timeouted = SavedComments.Where(x => x.Value.CommentBody.Time.ToLocalTime() < earliest).ToArray();
            foreach (var savedComment in timeouted) SavedComments.TryRemove(savedComment.Key, out _);

            Console.WriteLine($"[LatestCommentCacheService] Removed {timeouted.Length} comments");
        }
    }
}