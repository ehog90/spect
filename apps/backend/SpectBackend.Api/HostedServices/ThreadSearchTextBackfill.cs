using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SpectBackend.Interfaces;

namespace SpectBackend.HostedServices
{
    /// <summary>
    /// Adds the search text to threads saved before it was tracked, so thread search can use its index.
    /// Runs once at startup; the DAO enables the indexed search only after it completes.
    /// </summary>
    public sealed class ThreadSearchTextBackfill : BackgroundService
    {
        private readonly IMongoDao _mongoDao;
        private readonly ILogger<ThreadSearchTextBackfill> _logger;

        public ThreadSearchTextBackfill(IMongoDao mongoDao, ILogger<ThreadSearchTextBackfill> logger)
        {
            _mongoDao = mongoDao;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            try
            {
                var updated = await _mongoDao.BackfillThreadSearchTextAsync(stoppingToken);
                _logger.LogInformation("🧵 Thread search text backfilled for {Count} threads", updated);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                // Host is shutting down.
            }
            catch (Exception exception)
            {
                _logger.LogError(exception,
                    "⚠️ Thread search text backfill failed; search stays unindexed until restart");
            }
        }
    }
}
