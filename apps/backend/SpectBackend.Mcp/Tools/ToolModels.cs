using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

public sealed record LastKnownName(string? DisplayName, string? UserName);

public sealed record UserDetails(string UserId, string? DisplayName, string? Status, bool Blocked, bool Flagbot,
    string? Label, string? CustomName, DateTime? JoinDate, DateTime? LastSeen,
    IReadOnlyList<LastKnownName> LastKnownNames)
{
    // The custom name takes priority over names Disqus reported.
    public static UserDetails From(WorkerUser user)
    {
        var knownNames = user.LastKnownNames.Select(n => new LastKnownName(n.DisplayName, n.UserName)).ToList();
        var customName = string.IsNullOrWhiteSpace(user.CustomName) ? null : user.CustomName;
        var displayName = customName ?? knownNames.FirstOrDefault()?.DisplayName;
        return new UserDetails(user.UserId, displayName, user.Status, user.Blocked, user.Flagbot ?? false,
            user.Label, customName, user.JoinDate, user.LastSeen, OrderNames(customName, knownNames));
    }

    public static IReadOnlyList<LastKnownName> OrderNames(string? customName, IReadOnlyList<LastKnownName> knownNames)
    {
        if (string.IsNullOrWhiteSpace(customName))
        {
            return knownNames;
        }

        var names = new List<LastKnownName> { new(customName, null) };
        names.AddRange(knownNames.Where(n => !string.Equals(n.DisplayName, customName, StringComparison.Ordinal)));
        return names;
    }
}

public sealed record CommentCount(string UserId, DateTimeOffset From, DateTimeOffset To, long Count);

public sealed record CommentDto(string? DisqusId, DateTime Time, string? ForumId, string? ThreadName,
    string? ThreadLink, string? Message)
{
    public static CommentDto From(ApiComment comment) => new(comment.CommentBody?.DisqusId,
        comment.CommentBody?.Time ?? default, comment.ForumId, comment.ThreadBody?.Name, comment.ThreadBody?.Link,
        comment.CommentBody?.Message?.Raw);
}

public sealed record WordCount(string Word, int Count);
