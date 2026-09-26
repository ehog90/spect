using System;
using System.Linq;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using SpectBackend.Constants;
using SpectBackend.Entities.Disqus;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class DisqusWriteService : IDisqusWriteService
    {
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusClient _disqusClient;
        private readonly ILogger<DisqusWriteService> _logger;

        public DisqusWriteService(IMongoDao mongoDao, IDisqusClient disqusClient,
            ILogger<DisqusWriteService> logger)
        {
            _mongoDao = mongoDao;
            _disqusClient = disqusClient;
            _logger = logger;
            var regularTimer = Observable.Interval(TimeSpan.FromHours(3)).StartWith(-1L);
            regularTimer
                .Select(_ => Observable.FromAsync(BlockTrollsAsync))
                .Concat()
                .Subscribe(_ => { }, exception => _logger.LogError(exception, "Troll blocking failed"));
        }

        private async Task BlockTrollsAsync()
        {
            _logger.LogInformation("Checking for trolls");
            var trolls =
                (await _mongoDao.GetTopTrollsAsync(CancellationToken.None, TimeSpan.FromHours(100))).Where(t =>
                    t.UserId != OwnIds.REGOR_ID).ToList();
            var allRobots = await _mongoDao.GetAllRobotsAsync(CancellationToken.None);
            foreach (var troll in trolls)
            {
                await _disqusClient.BlockUser(troll.UserId, BuiltInUsers.REGOR);
                var comments =
                    await _mongoDao.GetLastCommentsForUserAsync(CancellationToken.None, troll.UserId,
                        TimeSpan.FromHours(3));
                foreach (var comment in comments)
                {
                    foreach (var robot in allRobots)
                    { await _disqusClient.ReportComment(comment, robot);
                    }
                }
            }
            _logger.LogInformation("All trolls are blocked.");
        }
        
    }
}