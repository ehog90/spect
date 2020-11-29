using System;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks.Dataflow;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.Extensions.Logging;

namespace DisqusFinderCore.Services
{
    public class LifeIndexService : ILifeIndexService
    {
        private readonly IMongoDao _mongoDao;
        private static readonly TimeSpan RegularCheckingInterval = TimeSpan.FromDays(7);
        private readonly ILogger<LifeIndexService> _logger;

        public LifeIndexService(IMongoDao mongoDao, ILogger<LifeIndexService> logger)
        {
            _mongoDao = mongoDao;
            _logger = logger;
            var regularTimer = Observable.Interval(RegularCheckingInterval).StartWith(-1L);
            regularTimer.Subscribe(UpdateLifeIndexes);
        }

        private async void UpdateLifeIndexes(long _)
        {
            _logger.LogInformation("Life index calculation started for all users.");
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

            _logger.LogInformation("Life index calculation finished.");
        }
    }
}