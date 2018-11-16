using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class DisqusSchedulerService : IDisqusSchedulerService
    {
        private readonly IDisqusEnricher _disqusEnricher;
        private readonly IMongoDao _mongoDao;
        private readonly ILatestCommentCacheService _latestCommentCacheService;
        private readonly IConfigService _configService;
        private static readonly TimeSpan RegularCheckingInterval = TimeSpan.FromSeconds(60);
        private static readonly TimeSpan SafeCheckingInterval = TimeSpan.FromHours(6);
        private IDisposable _regularTimerSubscription;
        private IDisposable _safeCheckingTimerSubscription;
        

        public DisqusSchedulerService(
            IDisqusEnricher disqusEnricher,
            IMongoDao mongoDao,
            ILatestCommentCacheService latestCommentCacheService,
            IConfigService configService)
        {
            Console.WriteLine("Disqus Finder service started.");
            _disqusEnricher = disqusEnricher;
            _latestCommentCacheService = latestCommentCacheService;
            _mongoDao = mongoDao;
            _configService = configService;

            var regularTimer = Observable.Interval(RegularCheckingInterval).StartWith(-1L);
            _regularTimerSubscription =  regularTimer.Subscribe(RegularCommentChecking);

            var safeCheckingTimer = Observable.Interval(SafeCheckingInterval).StartWith(-1).Delay(TimeSpan.FromMinutes(30));
            _safeCheckingTimerSubscription = safeCheckingTimer.Subscribe(SafeCommentChecking);
           
        }

        private void SafeCommentChecking(long _)
        {
            if (!_configService.CommentCheckingEnabled)
            {
                return;
            }

            CommentChecking(SafeCheckingInterval.TotalSeconds);
        }

        private void RegularCommentChecking(long _)
        {
            if (!_configService.CommentCheckingEnabled)
            {
                return;
            }

            CommentChecking(RegularCheckingInterval.TotalSeconds);
        }

        public async Task GetCommentsForCustomPeriod(TimeSpan timeSpan)
        {
            var watchedForums = _mongoDao.GetAllWatchedForums().ToArray();
            foreach (var forum in watchedForums)
            {
                Console.WriteLine($"[DisqusSchedulerService] [{forum.Name}] Obtaining comments for custom period");
                var allComments = new List<Comment>();
                var resultsFromForum =
                    await _disqusEnricher.GetLastCommentsForWatchedForum(timeSpan, forum);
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

                _latestCommentCacheService.PushNewComments(new CommentsAndForum(allComments, forum));
            }
        }

        private void CommentChecking(double checkingInterval)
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
                    _latestCommentCacheService.PushNewComments(new CommentsAndForum(allComments, forum));
                });
        }
    }
}