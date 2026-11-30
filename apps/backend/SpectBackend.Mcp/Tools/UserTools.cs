using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class UserTools(UserWorkerApiClient userWorker)
{
    [McpServerTool(Name = "search_users", UseStructuredContent = true, Title = "Search users", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Search Disqus users by display name or username. Also matches the custom name and the other names (OtherNames), so a result's Disqus name may differ from the keyword: a result whose CustomName or an OtherNames entry matches the keyword is the user searched for. Returns matching users with their IDs, which the other tools need. Name a user as \"CustomName (DisqusName)\", else \"matching OtherNames entry (DisqusName)\", else DisqusName. Only cached users are found.")]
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
     Description("Get the details of a Disqus user by user ID: status, label, custom name, join date, last seen and other names and known names. Name the user as \"CustomName (DisqusName)\", else \"OtherNames entry (DisqusName)\", else DisqusName; DisqusName is the name the user chose on Disqus, not a former name. Fails when the user is not in the cache.")]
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
     Description("Get the names a Disqus user is known by. In order of priority: the custom name (if set), the other names, then the names reported by Disqus (not former names). The first one must be used as the user's name. Fails when the user is not in the cache.")]
    public async Task<IReadOnlyList<LastKnownName>> GetUserLastNames(
        [Description("Disqus user ID, for example 278741749.")] string userId,
        CancellationToken cancellationToken = default)
    {
        var users = await userWorker.GetByIdsAsync([userId], cancellationToken);
        var user = users.FirstOrDefault() ?? throw new ArgumentException($"No cached user with ID {userId}.");
        return UserDetails.From(user).LastKnownNames;
    }
}
