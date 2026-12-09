using System;
using System.Threading;
using System.Threading.Tasks;
using System.Globalization;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using SpectBackend.Interfaces;

namespace SpectBackend.HostedServices
{
    /// <summary>
    /// Keeps the cached "latest media" window populated and correct: it rebuilds the window from Mongo once
    /// at startup (so the first requests are served from cache) and then on a fixed interval
    /// (<c>MEDIA_CACHE_REFRESH_MINUTES</c>, default 60). The periodic rebuild is authoritative, so it also
    /// repairs any drift from a write that was missed while Redis was briefly unavailable. Best-effort: a
    /// failed pass is logged and the next tick retries.
    /// </summary>
    public sealed class MediaCacheWarmer : BackgroundService
    {
        private readonly IMediaCache _mediaCache;
        private readonly ILogger<MediaCacheWarmer> _logger;
        private readonly TimeSpan _interval;

        public MediaCacheWarmer(IMediaCache mediaCache, ILogger<MediaCacheWarmer> logger)
        {
            _mediaCache = mediaCache;
            _logger = logger;
            _interval = ResolveInterval();
        }

        private static TimeSpan ResolveInterval()
        {
            var minutes = 60d;
            var configured = Environment.GetEnvironmentVariable("MEDIA_CACHE_REFRESH_MINUTES");
            if (double.TryParse(configured, NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed) &&
                parsed > 0)
                minutes = parsed;
            return TimeSpan.FromMinutes(minutes);
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            await RefreshAsync(stoppingToken);

            using var timer = new PeriodicTimer(_interval);
            try
            {
                while (await timer.WaitForNextTickAsync(stoppingToken))
                    await RefreshAsync(stoppingToken);
            }
            catch (OperationCanceledException)
            {
                // Host is shutting down.
            }
        }

        private async Task RefreshAsync(CancellationToken cancellationToken)
        {
            try
            {
                await _mediaCache.WarmLatestAsync(cancellationToken);
                _logger.LogDebug("🔥 Media cache latest feed refreshed");
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception,
                    "⚠️ Media cache refresh failed; latest feed will populate on first request / next tick");
            }
        }
    }
}
