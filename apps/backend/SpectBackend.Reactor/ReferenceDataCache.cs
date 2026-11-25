using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Reactor;

/// <summary>Snapshot of flagbotted users and robots, replaced atomically on every reload.</summary>
public sealed class ReferenceDataCache(ILogger<ReferenceDataCache> logger)
{
    private readonly TaskCompletionSource _initialLoad = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private volatile IReadOnlySet<string> _flagbottedUsers = new HashSet<string>();
    private volatile IReadOnlyList<DisqusCredential> _robots = [];

    public IReadOnlyList<DisqusCredential> Robots => _robots;
    public Task InitialLoad => _initialLoad.Task;

    public bool IsFlagbotted(string? userId) => userId is not null && _flagbottedUsers.Contains(userId);

    public async Task<RefreshResult> RefreshAsync(IUserWorkerClient userWorker, CancellationToken cancellationToken)
    {
        var users = (await userWorker.GetFlagbottedUserIdsAsync(cancellationToken)).ToHashSet();
        var robots = await userWorker.GetRobotsAsync(cancellationToken);
        var previous = _flagbottedUsers;
        _flagbottedUsers = users;
        _robots = robots;
        _initialLoad.TrySetResult();
        logger.LogInformation("🗂️ Swapped reference data snapshot: {FlagbottedCount} flagbotted users, {RobotCount} robots",
            users.Count, robots.Count);
        foreach (var robot in robots)
        {
            logger.LogInformation("🤖 Robot loaded: {Notes}", robot.Notes ?? "(no notes)");
        }
        return new RefreshResult(
            users.Count,
            robots.Count,
            users.Where(u => !previous.Contains(u)).Order().ToList(),
            previous.Where(u => !users.Contains(u)).Order().ToList());
    }
}

public sealed record RefreshResult(
    int FlagbottedCount,
    int RobotCount,
    IReadOnlyList<string> AddedFlagbotted,
    IReadOnlyList<string> RemovedFlagbotted);
