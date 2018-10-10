using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Reactive;
using System.Reactive.Linq;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class DisqusSchedulerService : IDisqusSchedulerService
    {
        private readonly IDisqusEnricher _disqusEnricher;
        private readonly IMongoDAO _mongoDao;
        private readonly ILatestCommentCacheService _latestCommentCacheService;
        private static readonly int CheckingInterval = 60;

        public DisqusSchedulerService(IDisqusEnricher disqusEnricher, IMongoDAO mongoDao, ILatestCommentCacheService  latestCommentCacheService)
        {
            Console.WriteLine("Disqus Finder service started.");
            _disqusEnricher = disqusEnricher;
            _latestCommentCacheService = latestCommentCacheService;
            _mongoDao = mongoDao;
            var timer = Observable.Interval(TimeSpan.FromSeconds(CheckingInterval)).StartWith(-1L);
            timer.Subscribe(OnTimerTicked);
        }

        private void OnTimerTicked(long obj)
        {
            var watchedForums = _mongoDao.GetAllWatchedForums().ToArray();
            _mongoDao.EnrichStatsWithEmtyEntries();
            var interval = CheckingInterval * 1000 / watchedForums.Length;
            Observable
                .Interval(TimeSpan.FromMilliseconds(interval))
                .StartWith(-1)
                .Zip(watchedForums.ToObservable(), (_, forum) => forum)
                .Subscribe(async (forum) => 
                {
                    Console.WriteLine($"[DisqusSchedulerService] [{forum.Name}] Obtaining comments");
                    var allComments = new List<Comment>();
                    var resultsFromForum = await _disqusEnricher.GetLastCommentsForWatchedForum(TimeSpan.FromSeconds(90), forum);
                    foreach (var disqusComment in resultsFromForum.Comments)
                    {
                        try
                        {
                            var commentToSave = await _disqusEnricher.GetCommentForSave(disqusComment);
                            allComments.Add(commentToSave);
                        }
                        catch (Exception exception)
                        {
                            Console.Error.WriteLine("[DisqusSchedulerService] Error when processing a comment");
                        }
                    }

                    _latestCommentCacheService.IncomingComments.OnNext(new CommentsAndForum(allComments, forum));
                });
        }
    }
}