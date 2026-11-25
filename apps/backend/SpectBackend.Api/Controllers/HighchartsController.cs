using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Returns forum statistics pre-formatted for direct use with the Highcharts charting library.</summary>
    [Route("/api/highcharts")]
    public class HighchartsController
    {
        private readonly IMongoDao _mongoDao;

        public HighchartsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        /// <summary>Returns comment-count statistics for every watched forum over the given trailing window.</summary>
        /// <param name="hours">Size of the trailing time window in hours (default 24).</param>
        [HttpGet("forums")]
        public async Task<List<HighchartsForumData>> GetStatsForAllForums(CancellationToken cancellationToken,
            [FromQuery] int hours = 24)
        {
            var timeSpan = TimeSpan.FromHours(hours);
            var watchedForums = await _mongoDao.GetAllWatchedForumsAsync(cancellationToken);
            var results = await _mongoDao.GetForumStatisticsAsync(cancellationToken, timeSpan);
            return watchedForums.AsParallel().Select(f => new HighchartsForumData(f, results))
                .OrderBy(d => d.Name)
                .ToList();
        }
    }
}