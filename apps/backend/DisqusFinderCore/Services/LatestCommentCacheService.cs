using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Reactive.Linq;
using System.Reactive.Subjects;
using System.Runtime.CompilerServices;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.EntityFrameworkCore.Internal;

namespace DisqusFinderCore.Services
{
    public class LatestCommentCacheService : ILatestCommentCacheService
    {

        private readonly ICommentManagerService _commentManagerService;
        private readonly IUserService _userService;
        
        private static readonly TimeSpan Timeout = TimeSpan.FromHours(30);
        public List<Comment> SavedComments { get; }

        public List<ThreadBody> LatestThreads => SavedComments.GroupBy(x => x.ThreadBody.ThreadId)
            .Select(x => x.First().ThreadBody).ToList();


        public LatestCommentCacheService(ICommentManagerService commentManagerService, IMongoDAO mongoDao, IUserService userService)
        {
            _commentManagerService = commentManagerService;
            _userService = userService;
            SavedComments = new List<Comment>();
            SavedComments.AddRange(mongoDao.GetAllComments(Timeout));
            var timer = Observable.Interval(TimeSpan.FromSeconds(30));
            timer.Subscribe(OnTimerTicked);
            Console.WriteLine($"[LatestCommentCacheService] Pre-loaded {SavedComments.Count} comments");
        }
      

        private void OnTimerTicked(long obj)
        {
            var earliest = DateTime.Now.Subtract(Timeout);
            var timeouted = SavedComments.Where(x => x.CommentBody.Time.ToLocalTime() < earliest).ToArray();
            foreach (var savedComment in timeouted)
            {
                SavedComments.Remove(savedComment);
            }

            Console.WriteLine($"[LatestCommentCacheService] Removed {timeouted.Length} comments");
        }

        public void PushNewComments(CommentsAndForum commentsAndForum)
        {
            Console.WriteLine(
                $"[LatestCommentCacheService] [{commentsAndForum.WatchedForum.Name}] Received {commentsAndForum.Comments.Count} comments from Disqus Scheduler");
            var dupes = new List<Comment>();
            var news = new List<Comment>();
            foreach (var toCheck in commentsAndForum.Comments)
            {
                var isNew = SavedComments.FirstOrDefault(y => y.CommentBody.DisqusId == toCheck.CommentBody.DisqusId) ==
                            null;
                if (isNew)
                {
                    news.Add(toCheck);
                }
                else
                {
                    dupes.Add(toCheck);
                }
            }

            SavedComments.AddRange(news);
            _commentManagerService.PushNewComments(new CommentsAndForum(news,commentsAndForum.WatchedForum));
            _userService.PushNewComments(new CommentsAndForum(news,commentsAndForum.WatchedForum));
            Console.WriteLine(
                $"[LatestCommentCacheService] [{commentsAndForum.WatchedForum.Name}] Dupe checking completed for incoming comments from {commentsAndForum.WatchedForum.Name}: {commentsAndForum.Comments.Count} comments. Dupes: {dupes.Count}, New: {news.Count}");
        }
    }
}