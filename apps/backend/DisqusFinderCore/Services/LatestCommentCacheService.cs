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

        private readonly ICommentManagerService _commentManagerService;
        
        private static readonly TimeSpan Timeout = TimeSpan.FromHours(12);
        public ConcurrentDictionary<string, Comment> SavedComments { get; }

        public List<ThreadBody> LatestThreads => SavedComments.GroupBy(x => x.Value.ThreadBody.ThreadId)
            .Select(x => x.First().Value.ThreadBody).ToList();


        public LatestCommentCacheService(ICommentManagerService commentManagerService, IMongoDao mongoDao)
        {
            _commentManagerService = commentManagerService;
            SavedComments = new ConcurrentDictionary<string, Comment>();
            var alreadySavedComments = mongoDao.GetAllComments(Timeout);
            foreach (var alreadySavedComment in alreadySavedComments)
            {
                SavedComments[alreadySavedComment.CommentBody.DisqusId] = alreadySavedComment;
            }
            var timer = Observable.Interval(TimeSpan.FromSeconds(30));
            timer.Subscribe(OnTimerTicked);
            Console.WriteLine($"[LatestCommentCacheService] Pre-loaded {SavedComments.Count} comments");
        }
      

        private void OnTimerTicked(long obj)
        {
            var earliest = DateTime.Now.Subtract(Timeout);
            var timeouted = SavedComments.Where(x => x.Value.CommentBody.Time.ToLocalTime() < earliest).ToArray();
            foreach (var savedComment in timeouted)
            {
                SavedComments.TryRemove(savedComment.Key, out _);
            }

            Console.WriteLine($"[LatestCommentCacheService] Removed {timeouted.Length} comments");
        }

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
                {
                    news.Add(toCheck);
                }
                else
                {
                    dupes.Add(toCheck);
                }
            }
            foreach (var comment in news)
            {
                SavedComments[comment.CommentBody.DisqusId] = comment;
            }
            await _commentManagerService.PushNewComments(new CommentsAndForum(news,commentsAndForum.WatchedForum));
            Console.WriteLine(
                $"[LatestCommentCacheService] [{commentsAndForum.WatchedForum.Name}] Dupe checking completed for incoming comments from {commentsAndForum.WatchedForum.Name}: {commentsAndForum.Comments.Count} comments. Dupes: {dupes.Count}, New: {news.Count}");
        }
    }
}