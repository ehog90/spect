using System;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Connections.Features;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/migration")]
    public class MigrationController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusSchedulerService _disqusScheduler;
        private readonly IConfigService _configService;

        public MigrationController(IMongoDao mongoDao, IDisqusSchedulerService disqusScheduler, IConfigService configService)
        {
            _mongoDao = mongoDao;
            _disqusScheduler = disqusScheduler;
            _configService = configService;
        }

    
        [HttpGet("load-comments")]
        public async Task<ActionResult<object>> LoadCommentsFor([FromQuery] int hours = 24)
        {
            TimeSpan safePeriod = TimeSpan.FromSeconds(90);
            Console.WriteLine("Disabling comment checking...");
            TimeSpan initPeriod = safePeriod;
            _configService.CommentCheckingEnabled = false;
            await Task.Delay(safePeriod);
            TimeSpan timeToFetch = TimeSpan.FromHours(hours);
            TimeSpan allTime = TimeSpan.Zero;
            TimeSpan elapsed;
            do
            {
                var commentCheckingWatch = Stopwatch.StartNew();
                Console.WriteLine("Fetching comments...");
                await _disqusScheduler.GetCommentsForCustomPeriod(timeToFetch);
                commentCheckingWatch.Stop();
                allTime = allTime + commentCheckingWatch.Elapsed;
                elapsed = commentCheckingWatch.Elapsed + initPeriod;
                initPeriod = TimeSpan.Zero;
                timeToFetch = elapsed;
            } while (elapsed > safePeriod);

            _configService.CommentCheckingEnabled = true;
            return new OkObjectResult($"Comment fetching done, it was taken {allTime} to finish.");
        }

        [HttpGet("populate-keywords")]
        public async Task<ActionResult<object>> PopulateKeywords()
        {
            Stopwatch stopwatch = Stopwatch.StartNew();
            await _mongoDao.PopulateKeywords();
            stopwatch.Stop();
            return new OkObjectResult($"Keywords populated: {stopwatch.Elapsed}");
        }

        [HttpGet("populate-historic-benchmarks")]
        public async Task<ActionResult<object>> PopulateHistoricBenchmarks()
        {
            Stopwatch stopwatch = Stopwatch.StartNew();
            await _mongoDao.PopulateHistoricBenchmarkFromTempUsers();
            stopwatch.Stop();
            return new OkObjectResult($"Historic benchmark populated: {stopwatch.Elapsed}");
        }
    }
}