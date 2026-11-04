using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SpectBackend.Interfaces;

namespace SpectBackend.HostedServices
{
    /// <summary>
    /// Adds trigram search keys to threads saved before they were tracked, so thread search can use the
    /// <c>sk</c> index. Runs once at startup; the DAO enables the indexed search path only after it completes.
    /// </summary>
    public sealed class ThreadSearchKeyBackfill : BackgroundService
    {
        private readonly IMongoDao _mongoDao;
        private readonly ILogger<ThreadSearchKeyBackfill> _logger;

        public ThreadSearchKeyBackfill(IMongoDao mongoDao, ILogger<ThreadSearchKeyBackfill> logger)
        {
            _mongoDao = mongoDao;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            try
            {
                var updated = await _mongoDao.BackfillThreadSearchKeysAsync(stoppingToken);
                _logger.LogInformation("🧵 Thread search keys backfilled for {Count} threads", updated);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                // Host is shutting down.
            }
            catch (Exception exception)
            {
                _logger.LogError(exception,
                    "⚠️ Thread search key backfill failed; search stays on the regex-only path until restart");
            }
        }
    }
}
