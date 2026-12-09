using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Legacy forum statistics endpoint. Use <c>/api/highcharts</c> instead.</summary>
    [Route("/api/forum-stats")]
    [Obsolete]
    public class StatisticsController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public StatisticsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        /// <summary>Returns raw per-forum comment counts for the given trailing window. <b>Deprecated</b> — use <c>GET /api/highcharts/forums</c>.</summary>
        /// <param name="hours">Size of the trailing time window in hours (default 24).</param>
        [HttpGet("overall")]
        public async Task<List<StatisticsEntry>> GetForumStatistics(CancellationToken cancellationToken,
            [FromQuery] int hours = 24)
        {
            var timeSpan = TimeSpan.FromHours(hours);
            return await _mongoDao.GetForumStatisticsAsync(cancellationToken, timeSpan);
        }
    }
}