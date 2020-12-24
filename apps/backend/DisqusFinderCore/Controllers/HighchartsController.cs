using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/highcharts")]
    public class HighchartsController
    {
        private readonly IMongoDao _mongoDao;

        public HighchartsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("forums")]
        public async Task<List<HighchartsForumData>> GetStatsForAllForums(CancellationToken cancellationToken,
            [FromQuery] int hours = 24, [FromQuery] string slug = "")
        {
            slug = slug == "all" ? "" : slug;
            var timeSpan = TimeSpan.FromHours(hours);
            var watchedForums = await _mongoDao.GetAllWatchedForumsAsync();
            var results = await _mongoDao.GetForumStatisticsAsyncV2(cancellationToken, timeSpan, slug);
            return watchedForums.AsParallel().Select(f => new HighchartsForumData(f, results))
                .OrderBy(d => d.Name)
                .ToList();
        }
    }
}