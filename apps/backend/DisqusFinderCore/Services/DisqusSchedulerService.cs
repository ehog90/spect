using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.Extensions.Logging;
using MoreLinq;

namespace DisqusFinderCore.Services
{
    public class DisqusSchedulerService : IDisqusSchedulerService
    {
        private readonly IDisqusEnricher _disqusEnricher;
        private readonly IDisqusClient _disqusClient;
        private readonly IMongoDao _mongoDao;
        private readonly ILatestCommentCacheService _latestCommentCacheService;
        private readonly IConfigService _configService;
        private readonly ILiveStreamService _liveStreamService;
        private static readonly TimeSpan RegularCheckingInterval = TimeSpan.FromSeconds(60);
        private readonly ILogger<DisqusSchedulerService> _logger;


        public DisqusSchedulerService(
            IDisqusEnricher disqusEnricher,
            IMongoDao mongoDao,
            ILatestCommentCacheService latestCommentCacheService,
            ILiveStreamService liveStreamService,
            IDisqusClient disqusClient,
            IConfigService configService,
            ILogger<DisqusSchedulerService> logger
        )
        {
            _disqusEnricher = disqusEnricher;
            _liveStreamService = liveStreamService;
            _latestCommentCacheService = latestCommentCacheService;
            _mongoDao = mongoDao;
            _configService = configService;
            _disqusClient = disqusClient;
            _logger = logger;

            var regularTimer = Observable.Interval(RegularCheckingInterval).StartWith(-1L);
            regularTimer.Subscribe(RegularCommentChecking);
            _logger.LogInformation("Disqus Finder service started.");
        }

        private async void RegularCommentChecking(long _)
        {
            if (!_configService.CommentCheckingEnabled)
            {
                return;
            }

            await CommentChecking(RegularCheckingInterval.TotalSeconds);
        }

        public async Task GetCommentsForCustomPeriod(TimeSpan timeSpan)
        {
            var watchedForums = await _mongoDao.GetActiveWatchedForumsAsync();
            foreach (var forum in watchedForums)
            {
                _logger.LogInformation($"[{forum.Name}] Obtaining comments for custom period");
                var allComments = new List<Comment>();
                var resultsFromForum =
                    await _disqusClient.GetLastCommentsForWatchedForum(timeSpan, forum);
                foreach (var disqusComment in resultsFromForum.Comments)
                {
                    try
                    {
                        var commentToSave = await _disqusEnricher.EnrichWithThread(disqusComment);
                        allComments.Add(commentToSave);
                    }
                    catch (Exception)
                    {
                        _logger.LogError("Error when processing a comment");
                    }
                }

                var uniqueThreads = allComments.DistinctBy(x => x.ThreadBody.ThreadId).Select(x => x.ThreadBody);
                await _liveStreamService.PushStream(uniqueThreads, forum);
                await _latestCommentCacheService.AddComments(new CommentsAndForum(allComments, forum));
            }
        }

        private async Task CommentChecking(double checkingInterval)
        {
            var watchedForums = await _mongoDao.GetActiveWatchedForumsAsync();
            await _mongoDao.EnrichStatsWithEmptyEntriesAsync(CancellationToken.None);
            var interval = checkingInterval * 1000 / watchedForums.Count;
            Observable
                .Interval(TimeSpan.FromMilliseconds(interval))
                .StartWith(-1)
                .Zip(watchedForums.ToObservable(), (_, forum) => forum)
                .Subscribe(async forum =>
                {
                    _logger.LogInformation($"[{forum.Name}] Obtaining comments");
                    var allComments = new List<Comment>();
                    var resultsFromForum =
                        await _disqusClient.GetLastCommentsForWatchedForum(TimeSpan.FromSeconds(90), forum);
                    foreach (var disqusComment in resultsFromForum.Comments)
                    {
                        try
                        {
                            var commentToSave = await _disqusEnricher.EnrichWithThread(disqusComment);
                            allComments.Add(commentToSave);
                        }
                        catch (Exception exception)
                        {
                            _logger.LogError("Error when processing a comment");
                        }
                    }

                    await _latestCommentCacheService.AddComments(new CommentsAndForum(allComments, forum));
                });
        }
    }
}