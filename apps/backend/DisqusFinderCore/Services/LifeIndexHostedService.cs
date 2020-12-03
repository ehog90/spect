using System;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Threading.Tasks.Dataflow;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using NCrontab;

namespace DisqusFinderCore.Services
{
    public class LifeIndexHostedService : IHostedService
    {
        private readonly CrontabSchedule _schedule;
        private readonly IMongoDao _mongoDao;
        private readonly ILogger<LifeIndexHostedService> _logger;
        private DateTime _nextRun;
        private readonly string Schedule = "0 0 * * 6";

        public LifeIndexHostedService(IMongoDao mongoDao, ILogger<LifeIndexHostedService> logger)
        {
            _mongoDao = mongoDao;
            _logger = logger;
            _schedule = CrontabSchedule.Parse(Schedule, new CrontabSchedule.ParseOptions {IncludingSeconds = false});
            _nextRun = _schedule.GetNextOccurrence(DateTime.Now);
        }

        public async Task StartAsync(CancellationToken cancellationToken)
        {
            var timer = Observable.Interval(TimeSpan.FromSeconds(1));
            timer.Subscribe(OnTick);
        }

        public async void OnTick(long _)
        {
            var now = DateTime.Now;
            var nextRun = _schedule.GetNextOccurrence(now);
            if (now > _nextRun)
            {
                _logger.LogInformation($"Life index calculation started (next execution time is: {nextRun}");
                await UpdateLifeIndexes();
                _logger.LogInformation($"Life index calculation finished (next execution time is: {nextRun}");
                _nextRun = _schedule.GetNextOccurrence(DateTime.Now);
            }
        }

        public Task StopAsync(CancellationToken cancellationToken)
        {
            throw new System.NotImplementedException();
        }

        private async Task UpdateLifeIndexes()
        {
            var usersCursor = await _mongoDao.GetAllUsersCursoredAsync(CancellationToken.None);
            while (await usersCursor.MoveNextAsync())
            {
                var userBatch = usersCursor.Current;
                var userBlock = new ActionBlock<FullExtendedUserData>(
                    async user =>
                    {
                        var lifeIndex = user.CalculateLifeIndexLastMonth();
                        if (!Double.IsInfinity(lifeIndex))
                        {
                            await _mongoDao.AppendLifeIndexToUser(CancellationToken.None, user.UserId, lifeIndex);
                        }
                    },
                    new ExecutionDataflowBlockOptions
                    {
                        MaxDegreeOfParallelism = 3
                    });
                await userBlock.PostAllAndWait(userBatch);
            }
        }
    }
}