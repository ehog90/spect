using System;
using System.Diagnostics;
using System.Threading.Tasks;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/migration")]
    public class MigrationController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusSchedulerService _disqusScheduler;
        private readonly IConfigService _configService;
        private readonly ILogger<MigrationController> _logger;

        public MigrationController(IMongoDao mongoDao, IDisqusSchedulerService disqusScheduler,
            IConfigService configService, ILogger<MigrationController> logger)
        {
            _mongoDao = mongoDao;
            _disqusScheduler = disqusScheduler;
            _configService = configService;
            _logger = logger;
        }


        [HttpGet("migrate-media-users")]
        public async Task TransformMediaUsers()
        {
            await _mongoDao.MigrateMediaAsync();
        }

        [HttpGet("backfill-comments")]
        public async Task<ActionResult<object>> LoadCommentsFor([FromQuery] int hours = 24)
        {
            TimeSpan safePeriod = TimeSpan.FromSeconds(90);
            _logger.LogWarning("Disabling comment checking...");
            TimeSpan initPeriod = safePeriod;
            _configService.CommentCheckingEnabled = false;
            await Task.Delay(safePeriod);
            TimeSpan timeToFetch = TimeSpan.FromHours(hours);
            TimeSpan allTime = TimeSpan.Zero;
            TimeSpan elapsed;
            do
            {
                var commentCheckingWatch = Stopwatch.StartNew();
                _logger.LogInformation("Fetching comments...");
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
    }
}