using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Processor;

/// <summary>Snapshot of flagbotted users and robots, refreshed periodically from MongoDB.</summary>
public sealed class ReferenceDataCache
{
    private readonly TaskCompletionSource _initialLoad = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private volatile IReadOnlyList<string> _flagbottedUsers = [];
    private volatile IReadOnlyList<DisqusCredential> _robots = [];

    public IReadOnlyList<string> FlagbottedUsers => _flagbottedUsers;
    public IReadOnlyList<DisqusCredential> Robots => _robots;
    public Task InitialLoad => _initialLoad.Task;

    public async Task RefreshAsync(IMongoDao mongoDao, CancellationToken cancellationToken)
    {
        _flagbottedUsers = (await mongoDao.GetFlagbottedUsersAsync(cancellationToken)).Select(x => x.UserId).ToList();
        _robots = await mongoDao.GetAllRobotsAsync(cancellationToken);
        _initialLoad.TrySetResult();
    }
}

public sealed class ReferenceDataRefresher(
    ReferenceDataCache cache,
    IMongoDao mongoDao,
    ILogger<ReferenceDataRefresher> logger) : BackgroundService
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(10);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(Interval);
        do
        {
            try
            {
                logger.LogInformation("🤖 Loading robot and flagbot data");
                await cache.RefreshAsync(mongoDao, stoppingToken);
                logger.LogInformation("✅ Robot and flagbot data loaded.");
            }
            catch (Exception exception) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogError(exception, "⚠️ Flagbot refresh failed");
            }
        } while (await WaitAsync(timer, stoppingToken));
    }

    private static async Task<bool> WaitAsync(PeriodicTimer timer, CancellationToken cancellationToken)
    {
        try
        {
            return await timer.WaitForNextTickAsync(cancellationToken);
        }
        catch (OperationCanceledException)
        {
            return false;
        }
    }
}
