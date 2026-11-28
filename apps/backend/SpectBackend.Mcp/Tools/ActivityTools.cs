using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class ActivityTools(IMongoDao mongoDao)
{
    [McpServerTool(Name = "get_recent_user_activity", UseStructuredContent = true, Title = "Get recently active users",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get the users who recently commented, grouped by forum, most recently active first. Derived from the latest ingested comments. Returns user IDs only; use get_user_details for names.")]
    public async Task<IReadOnlyList<ForumUserActivity>> GetRecentUserActivity(
        [Description("Only return this forum (Disqus forum ID). Omit for all forums.")] string? forumId = null,
        [Description("Maximum number of users per forum (1-200, default 20).")] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var activity = (await mongoDao.GetRecentCommentsAsync(cancellationToken)).GetRecentAciivityEntries();
        var take = Math.Clamp(limit, 1, 200);
        return activity
            .Where(a => string.IsNullOrWhiteSpace(forumId) ||
                        string.Equals(a.ForumId, forumId, StringComparison.OrdinalIgnoreCase))
            .Select(ForumUserActivity.From)
            .Select(a => a with { Users = a.Users.Take(take).ToList() })
            .ToList();
    }
}
