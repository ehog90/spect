using System;
using System.Diagnostics;
using System.Threading.Tasks;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace DisqusFinderCore.Services
{
    public class BackfillCommentsHostedService : HostedCronService
    {
        private readonly ILogger<BackfillCommentsHostedService> _logger;
        private readonly IConfigService _configService;
        private readonly IDisqusSchedulerService _disqusScheduler;

        public BackfillCommentsHostedService(ILogger<BackfillCommentsHostedService> logger,
            IConfigService configService, IDisqusSchedulerService disqusScheduler) : base("0 */6 * * *")
        {
            _logger = logger;
            _configService = configService;
            _disqusScheduler = disqusScheduler;
        }

        protected override async void OnExecute(DateTime execTime)
        {
            TimeSpan safePeriod = TimeSpan.FromSeconds(90);
            _logger.LogWarning("Disabling comment checking...");
            TimeSpan initPeriod = safePeriod;
            _configService.CommentCheckingEnabled = false;
            await Task.Delay(safePeriod);
            TimeSpan timeToFetch = TimeSpan.FromHours(6);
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
            _logger.LogWarning("Backfill done, Enabling comment checking...");
        }

        protected override void OnInfo(DateTime execTime)
        {
            _logger.LogInformation($"Next safe-backfilling is scheduled at: {execTime}");
        }
    }
}