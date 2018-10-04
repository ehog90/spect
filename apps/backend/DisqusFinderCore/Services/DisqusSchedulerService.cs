using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class DisqusSchedulerService : IDisqusSchedulerService
    {
        private readonly IDisqusEnricher _disqusEnricher;
        private readonly IMongoDAO _mongoDao;
        private readonly ILatestCommentCacheService _latestCommentCacheService;

        public DisqusSchedulerService(IDisqusEnricher disqusEnricher, IMongoDAO mongoDao, ILatestCommentCacheService  latestCommentCacheService)
        {
            Console.WriteLine("Disqus Finder service started.");
            _disqusEnricher = disqusEnricher;
            _latestCommentCacheService = latestCommentCacheService;
            _mongoDao = mongoDao;
            var timer = Observable.Interval(TimeSpan.FromSeconds(60));
            timer.Subscribe(OnTimerTicked);
            OnTimerTicked(0);
        }

        private async void OnTimerTicked(long obj)
        {
            var watchedForums = _mongoDao.GetAllWatchedForums().ToArray();
            var allResult = (await _disqusEnricher.GetLastCommentsForWatchedEntities(TimeSpan.FromSeconds(90), watchedForums)).ToArray();
            var allComments = new List<CommentAndForum>();

            Console.WriteLine($"[DisqusSchedulerService] Obtaining comments {watchedForums.Length} disqus forums");
            foreach (var commentsByForum in allResult)
            {
                foreach (var disqusComment in commentsByForum.Comments)
                {
                    try
                    {
                        var commentToSave = await _disqusEnricher.GetCommentForSave(disqusComment);
                        allComments.Add(new CommentAndForum(commentToSave, commentsByForum.WatchedForum));
                    }
                    catch (Exception exception)
                    {
                        Console.Error.WriteLine("[DisqusSchedulerService] Error when processing a comment");
                    }
                }
            }
            _latestCommentCacheService.IncomingComments.OnNext(allComments);
            Console.WriteLine($"[DisqusSchedulerService] Obtained {allComments.Count} comments {watchedForums.Length} disqus forums");
        }
    }
}