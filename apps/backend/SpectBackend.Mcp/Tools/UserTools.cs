using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class UserTools(UserWorkerApiClient userWorker)
{
    [McpServerTool(Name = "search_users", UseStructuredContent = true, Title = "Search users", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Search Disqus users by display name or username. Returns matching users with their IDs, which the other tools need. The custom name (if set) is returned as the display name in place of the Disqus name and must be used as the user's name; the Disqus display name is not a former name. Only cached users are found.")]
    public async Task<IReadOnlyList<UserDetails>> SearchUsers(
        [Description("Text to match against display name or username.")] string keyword,
        [Description("Maximum number of users to return (1-100, default 10).")] int limit = 10,
        CancellationToken cancellationToken = default)
    {
        var users = await userWorker.SearchAsync(keyword, Math.Clamp(limit, 1, 100), cancellationToken);
        return users.Select(UserDetails.From).ToList();
    }

    [McpServerTool(Name = "get_user_details", UseStructuredContent = true, Title = "Get user details", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the details of a Disqus user by user ID: status, label, custom name, join date, last seen and known names. If a custom name is set, use it as the user's name; the Disqus display name is not a former name. Fails when the user is not in the cache.")]
    public async Task<UserDetails> GetUserDetails(
        [Description("Disqus user ID, for example 278741749.")] string userId,
        CancellationToken cancellationToken = default)
    {
        var users = await userWorker.GetByIdsAsync([userId], cancellationToken);
        var user = users.FirstOrDefault() ?? throw new ArgumentException($"No cached user with ID {userId}.");
        return UserDetails.From(user);
    }

    [McpServerTool(Name = "get_user_last_names", UseStructuredContent = true, Title = "Get user names", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the names a Disqus user is known by. The custom name (if set) comes first and must be used as the user's name; the other names are those reported by Disqus, not former names. Fails when the user is not in the cache.")]
    public async Task<IReadOnlyList<LastKnownName>> GetUserLastNames(
        [Description("Disqus user ID, for example 278741749.")] string userId,
        CancellationToken cancellationToken = default)
    {
        var users = await userWorker.GetByIdsAsync([userId], cancellationToken);
        var user = users.FirstOrDefault() ?? throw new ArgumentException($"No cached user with ID {userId}.");
        return UserDetails.From(user).LastKnownNames;
    }
}
