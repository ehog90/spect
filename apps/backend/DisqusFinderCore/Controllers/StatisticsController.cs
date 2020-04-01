using System;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/forum-stats")]
    public class StatisticsController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public StatisticsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("overall")]
        public async Task<WatchRuleAndStat> GetForumStatistics(CancellationToken cancellationToken,
            [FromQuery] int hours = 24)
        {
            var timeSpan = TimeSpan.FromHours(hours);
            return await _mongoDao.GetForumStatisticsAsync(cancellationToken, timeSpan);
        }

        [HttpGet("by-slug/{slug}")]
        public async Task<WatchRuleAndStat> GetForumStatisticsBySlug(CancellationToken cancellationToken,
            [FromRoute] string slug, [FromQuery] int hours = 24)
        {
            var timeSpan = TimeSpan.FromHours(hours);
            return await _mongoDao.GetForumStatisticsAsync(cancellationToken, timeSpan, StatisticsType.WATCH_RULE,
                slug);
        }
    }
}