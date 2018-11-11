using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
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
        private readonly IConfigService _configService;
        private static readonly int RegularCheckingInterval = 60;

        public DisqusSchedulerService(
            IDisqusEnricher disqusEnricher,
            IMongoDAO mongoDao,
            ILatestCommentCacheService latestCommentCacheService,
            IConfigService configService)
        {
            Console.WriteLine("Disqus Finder service started.");
            _disqusEnricher = disqusEnricher;
            _latestCommentCacheService = latestCommentCacheService;
            _mongoDao = mongoDao;
            _configService = configService;

            var regularTimer = Observable.Interval(TimeSpan.FromSeconds(RegularCheckingInterval)).StartWith(-1L);
            regularTimer.Subscribe(RegularCommentChecking);

            var safeCheckingTimer = Observable.Interval(TimeSpan.FromHours(2));
            safeCheckingTimer.Subscribe(SafeCommentChecking);
        }

        private void SafeCommentChecking(long _)
        {
            if (!_configService.CommentCheckingEnabled)
            {
                return;
            }
        }

        private void RegularCommentChecking(long _)
        {
            if (!_configService.CommentCheckingEnabled)
            {
                return;
            }
            CommentChecking(RegularCheckingInterval);
        }

        private void CommentChecking(int checkingInterval)
        {
            var watchedForums = _mongoDao.GetAllWatchedForums().ToArray();
            _mongoDao.EnrichStatsWithEmtyEntries();
            var interval = checkingInterval * 1000 / watchedForums.Length;
            Observable
                .Interval(TimeSpan.FromMilliseconds(interval))
                .StartWith(-1)
                .Zip(watchedForums.ToObservable(), (_, forum) => forum)
                .Subscribe(async forum =>
                {
                    Console.WriteLine($"[DisqusSchedulerService] [{forum.Name}] Obtaining comments");
                    var allComments = new List<Comment>();
                    var resultsFromForum =
                        await _disqusEnricher.GetLastCommentsForWatchedForum(TimeSpan.FromSeconds(90), forum);
                    foreach (var disqusComment in resultsFromForum.Comments)
                    {
                        try
                        {
                            var commentToSave = await _disqusEnricher.GetCommentForSave(disqusComment);
                            allComments.Add(commentToSave);
                        }
                        catch (Exception)
                        {
                            Console.Error.WriteLine("[DisqusSchedulerService] Error when processing a comment");
                        }
                    }

                    _latestCommentCacheService.IncomingComments.OnNext(new CommentsAndForum(allComments, forum));
                });
        }
    }
}