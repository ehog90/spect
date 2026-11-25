using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Reactor;

/// <summary>Snapshot of flagbotted users and robots, replaced atomically on every reload.</summary>
public sealed class ReferenceDataCache
{
    private readonly TaskCompletionSource _initialLoad = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private volatile IReadOnlySet<string> _flagbottedUsers = new HashSet<string>();
    private volatile IReadOnlyList<DisqusCredential> _robots = [];

    public IReadOnlyList<DisqusCredential> Robots => _robots;
    public Task InitialLoad => _initialLoad.Task;

    public bool IsFlagbotted(string? userId) => userId is not null && _flagbottedUsers.Contains(userId);

    public async Task<(int Flagbotted, int Robots)> RefreshAsync(IMongoDao mongoDao, CancellationToken cancellationToken)
    {
        var users = (await mongoDao.GetFlagbottedUsersAsync(cancellationToken)).Select(x => x.UserId).ToHashSet();
        var robots = await mongoDao.GetAllRobotsAsync(cancellationToken);
        _flagbottedUsers = users;
        _robots = robots;
        _initialLoad.TrySetResult();
        return (users.Count, robots.Count);
    }
}
