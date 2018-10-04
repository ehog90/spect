using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Reactive.Subjects;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.EntityFrameworkCore.Internal;

namespace DisqusFinderCore.Services
{
    public class LatestCommentCacheService : ILatestCommentCacheService
    {
        private static readonly TimeSpan Timeout = TimeSpan.FromMinutes(10);
        public List<Comment> SavedComments { get; }
        public List<ThreadBody> LatestThreads => SavedComments.GroupBy(x => x.ThreadBody.ThreadId)
            .Select(x => x.First().ThreadBody).ToList();
        public ISubject<List<CommentAndForum>> NewComments { get; }
        public ISubject<List<CommentAndForum>> DupeComments { get; }
        public ISubject<List<CommentAndForum>> IncomingComments { get; }

        public LatestCommentCacheService(IMongoDAO mongoDao)
        {
            NewComments = new Subject<List<CommentAndForum>>();
            DupeComments = new Subject<List<CommentAndForum>>();
            IncomingComments = new Subject<List<CommentAndForum>>();
            SavedComments = new List<Comment>();
            SavedComments.AddRange(mongoDao.GetAllCommentsFromLastDay(Timeout));
            var timer = Observable.Interval(TimeSpan.FromSeconds(30));
            timer.Subscribe(OnTimerTicked);
            Console.WriteLine($"[LatestCommentCacheService] Pre-loaded {SavedComments.Count} comments");
            IncomingComments.Subscribe(OnCommentsReceived);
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

        private void OnCommentsReceived(List<CommentAndForum> commentsData)
        {
            Console.WriteLine(
                $"[LatestCommentCacheService] Received {commentsData.Count} comments from Disqus Scheduler");
            var dupes = new List<CommentAndForum>();
            var news = new List<CommentAndForum>();
            foreach (var toCheck in commentsData)
            {
                var isNew = SavedComments.FirstOrDefault(y => y.CommentBody.DisqusId == toCheck.Comment.CommentBody.DisqusId) ==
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

            SavedComments.AddRange(news.Select(x => x.Comment));
            DupeComments.OnNext(dupes);
            NewComments.OnNext(news);
            Console.WriteLine(
                $"[LatestCommentCacheService] Dupe checking completed for {commentsData.Count} comments. Dupes: {dupes.Count}, New: {news.Count}");
        }
    }
}