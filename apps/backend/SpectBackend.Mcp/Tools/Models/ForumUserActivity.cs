using System.ComponentModel;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Mcp.Tools;

[Description("Recently active users of one forum.")]
public sealed record ForumUserActivity(
    [property: Description("Disqus forum ID. Use get_watched_forum for the forum name.")]
    string? ForumId,
    [property: Description("Users who recently commented in the forum, most recently active first.")]
    IReadOnlyList<RecentActiveUser> Users)
{
    public static ForumUserActivity From(RecentUserActivity activity) => new(activity.ForumId,
        activity.Activity
            .OrderByDescending(entry => entry.LastTime)
            .Select(entry => new RecentActiveUser(entry.UserId, entry.LastTime, entry.Count))
            .ToList());
}
