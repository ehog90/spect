using SpectBackend.Constants;
using StackExchange.Redis;

namespace SpectBackend.Reactor;

/// <summary>
/// Listens on the Redis pub/sub channel the API publishes to when a user is flagbotted or unflagbotted, and
/// triggers a reload. Every replica subscribes, so all of them see the change. Pub/sub is fire-and-forget, so a
/// reload is also requested whenever the Redis connection is restored.
/// </summary>
public sealed class FlagbotChangeSubscriber(
    IConnectionMultiplexer redis,
    ReferenceDataRefresher refresher,
    ILogger<FlagbotChangeSubscriber> logger) : BackgroundService
{
    private static readonly RedisChannel Channel = RedisChannel.Literal(RedisChannels.FlagbotChanged);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Yield();
        var subscriber = redis.GetSubscriber();

        redis.ConnectionFailed += OnConnectionFailed;
        redis.ConnectionRestored += OnConnectionRestored;

        try
        {
            await subscriber.SubscribeAsync(Channel, OnMessage);
            logger.LogInformation("📣 Subscribed to Redis channel {Channel}", RedisChannels.FlagbotChanged);
            await Task.Delay(Timeout.Infinite, stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
        finally
        {
            redis.ConnectionFailed -= OnConnectionFailed;
            redis.ConnectionRestored -= OnConnectionRestored;
            try
            {
                await subscriber.UnsubscribeAsync(Channel);
            }
            catch (Exception exception)
            {
                logger.LogWarning(exception, "⚠️ Failed to unsubscribe from Redis channel {Channel}",
                    RedisChannels.FlagbotChanged);
            }
        }
    }

    private void OnMessage(RedisChannel channel, RedisValue message)
    {
        logger.LogInformation("📣 Flagbot change received on {Channel}: {Change}", channel.ToString(),
            message.ToString());
        refresher.RequestReload("flagbot-change");
    }

    private void OnConnectionFailed(object? sender, ConnectionFailedEventArgs args) =>
        logger.LogWarning(args.Exception, "⚠️ Redis connection failed ({FailureType}) on {EndPoint}",
            args.FailureType, args.EndPoint);

    private void OnConnectionRestored(object? sender, ConnectionFailedEventArgs args)
    {
        logger.LogInformation("🔌 Redis connection restored on {EndPoint}; reloading in case changes were missed",
            args.EndPoint);
        refresher.RequestReload("redis-reconnect");
    }
}
