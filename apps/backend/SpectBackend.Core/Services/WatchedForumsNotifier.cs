using System;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using SpectBackend.Constants;
using SpectBackend.Interfaces;
using StackExchange.Redis;

namespace SpectBackend.Services
{
    /// <summary>
    /// Publishes a signal on Redis when a watched forum changes. Only the forum's ID is sent: the subscribers load the
    /// forums from MongoDB themselves.
    /// </summary>
    public class WatchedForumsNotifier : IWatchedForumsNotifier
    {
        private static readonly RedisChannel Channel = RedisChannel.Literal(RedisChannels.WatchedForumsChanged);

        private readonly IConnectionMultiplexer _redis;
        private readonly ILogger<WatchedForumsNotifier> _logger;

        public WatchedForumsNotifier(IConnectionMultiplexer redis, ILogger<WatchedForumsNotifier> logger)
        {
            _redis = redis;
            _logger = logger;
        }

        public async Task NotifyChangedAsync(string disqusId)
        {
            try
            {
                var receivers = await _redis.GetSubscriber().PublishAsync(Channel, disqusId);
                _logger.LogInformation("📣 Watched forum {DisqusId} changed, {Receivers} subscriber(s) notified",
                    disqusId, receivers);
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "⚠️ Could not publish the change of watched forum {DisqusId}", disqusId);
            }
        }
    }
}
