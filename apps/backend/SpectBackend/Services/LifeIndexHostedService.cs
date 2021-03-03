using System;
using System.Threading;
using System.Threading.Tasks.Dataflow;
using Microsoft.Extensions.Logging;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class LifeIndexHostedService : HostedCronService
    {
        private readonly IMongoDao _mongoDao;
        private readonly ILogger<LifeIndexHostedService> _logger;

        public LifeIndexHostedService(IMongoDao mongoDao, ILogger<LifeIndexHostedService> logger) : base("0 0 * * 6")
        {
            _mongoDao = mongoDao;
            _logger = logger;
        }


        protected override async void OnExecute(DateTime execTime)
        {
            _logger.LogInformation($"Life index calculation started (next execution time is: {execTime}");
            var usersCursor = await _mongoDao.GetAllUsersCursoredAsync(CancellationToken.None);
            while (await usersCursor.MoveNextAsync())
            {
                var userBatch = usersCursor.Current;
                var userBlock = new ActionBlock<FullUserData>(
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
            _logger.LogInformation($"Life index calculation finished (next execution time is: {execTime}");
        }

        protected override void OnInfo(DateTime execTime)
        {
            _logger.LogInformation($"Next life index calculation is scheduled at: {execTime}");
        }
    }
}