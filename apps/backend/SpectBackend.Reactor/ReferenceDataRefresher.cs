using System.Diagnostics;
using System.Threading.Channels;
using SpectBackend.Interfaces;

namespace SpectBackend.Reactor;

/// <summary>
/// Reloads <see cref="ReferenceDataCache"/> from the user worker on startup, on request (e.g. a flagbot change
/// published over Redis) and periodically as a safety net. Requests that arrive while a reload is queued are coalesced.
/// </summary>
public sealed class ReferenceDataRefresher(
    ReferenceDataCache cache,
    IUserWorkerClient userWorker,
    ILogger<ReferenceDataRefresher> logger) : BackgroundService
{
    private static readonly TimeSpan SafetyInterval = TimeSpan.FromMinutes(10);
    private static readonly TimeSpan RetryDelay = TimeSpan.FromSeconds(10);

    private readonly Channel<string> _requests = Channel.CreateBounded<string>(
        new BoundedChannelOptions(1) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });

    public void RequestReload(string reason) => _requests.Writer.TryWrite(reason);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Yield();
        RequestReload("startup");
        var timerLoop = RunSafetyTimerAsync(stoppingToken);

        try
        {
            await foreach (var reason in _requests.Reader.ReadAllAsync(stoppingToken))
            {
                await ReloadAsync(reason, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }

        await timerLoop;
    }

    private async Task ReloadAsync(string reason, CancellationToken cancellationToken)
    {
        var stopwatch = Stopwatch.StartNew();
        logger.LogInformation("🤖 Reloading flagbotted users and robots (reason: {Reason})", reason);
        try
        {
            var result = await cache.RefreshAsync(userWorker, cancellationToken);
            logger.LogInformation(
                "✅ Reference data reloaded in {ElapsedMs} ms: {FlagbottedCount} flagbotted users, {RobotCount} robots",
                stopwatch.ElapsedMilliseconds, result.FlagbottedCount, result.RobotCount);

            if (result.AddedFlagbotted.Count > 0 || result.RemovedFlagbotted.Count > 0)
            {
                logger.LogInformation(
                    "🚩 Flagbotted users changed (reason: {Reason}): +{AddedCount} [{Added}], -{RemovedCount} [{Removed}]",
                    reason, result.AddedFlagbotted.Count, string.Join(", ", result.AddedFlagbotted),
                    result.RemovedFlagbotted.Count, string.Join(", ", result.RemovedFlagbotted));
            }
            else
            {
                logger.LogInformation("🚩 Flagbotted users unchanged (reason: {Reason})", reason);
            }
        }
        catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogError(exception, "⚠️ Reference data reload failed (reason: {Reason}); retrying in {RetrySeconds}s",
                reason, RetryDelay.TotalSeconds);
            await Task.Delay(RetryDelay, cancellationToken);
            RequestReload("retry");
        }
    }

    private async Task RunSafetyTimerAsync(CancellationToken cancellationToken)
    {
        using var timer = new PeriodicTimer(SafetyInterval);
        try
        {
            while (await timer.WaitForNextTickAsync(cancellationToken))
            {
                RequestReload("periodic");
            }
        }
        catch (OperationCanceledException)
        {
        }
    }
}
