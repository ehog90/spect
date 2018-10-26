using System;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/forum-stats")]
    public class StatisticsController : Controller
    {
        private readonly IMongoDAO _mongoDao;

        public StatisticsController(IMongoDAO mongoDao)
        {
            _mongoDao = mongoDao;
        }
        
        [HttpGet("overall")]
        public WatchRuleAndStat GetForumStatistics([FromQuery] int hours = 24)
        {
            var timeSpan = TimeSpan.FromHours(hours);
            return _mongoDao.GetForumStatistics(timeSpan);
        }

        [HttpGet("by-slug/{slug}")]
        public WatchRuleAndStat GetForumStatisticsBySlug([FromRoute] string slug, [FromQuery] int hours = 24)
        {
            var timeSpan = TimeSpan.FromHours(hours);
            return _mongoDao.GetForumStatistics(timeSpan, StatisticsType.WATCH_RULE, slug);
        }
    }
}