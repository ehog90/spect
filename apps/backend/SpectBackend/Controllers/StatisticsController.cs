using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/forum-stats")]
    [Obsolete]
    public class StatisticsController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public StatisticsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("overall")]
        public async Task<List<StatisticsEntry>> GetForumStatistics(CancellationToken cancellationToken,
            [FromQuery] int hours = 24)
        {
            var timeSpan = TimeSpan.FromHours(hours);
            return await _mongoDao.GetForumStatisticsAsync(cancellationToken, timeSpan);
        }
    }
}