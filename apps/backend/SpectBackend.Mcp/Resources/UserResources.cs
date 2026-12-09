using System.ComponentModel;
using System.Text.Json;
using ModelContextProtocol;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;
using SpectBackend.Mcp.Tools;

namespace SpectBackend.Mcp.Resources;

/// <summary>
/// A Spect user as an MCP resource: <c>spect://users/{userId}</c>, the <see cref="UserDetails"/> of the user as JSON.
/// Clients find the IDs with completion (<see cref="UserCompletion"/>) or <c>search_users</c>.
/// </summary>
[McpServerResourceType]
public sealed class UserResources(UserWorkerApiClient userWorker)
{
    public const string UriPrefix = "spect://users/";
    public const string UriTemplate = UriPrefix + "{userId}";
    public const string MimeType = "application/json";

    [McpServerResource(UriTemplate = UriTemplate, Name = "user", Title = "Spect user", MimeType = MimeType),
     Description("A Disqus user from the user cache: names (custom name = SPECT-es név, other names = egyéb ismert nevek, Disqus names), status, Disqus block, label (gyűjtőcímke).")]
    public async Task<TextResourceContents> GetUser(
        [Description("Disqus user ID.")] string userId,
        CancellationToken cancellationToken = default) =>
        await ReadAsync(userWorker, userId, cancellationToken);

    /// <summary>The resource contents of one user; fails when the user is not in the cache.</summary>
    public static async Task<TextResourceContents> ReadAsync(UserWorkerApiClient userWorker, string userId,
        CancellationToken cancellationToken)
    {
        var id = ParseUserId(userId);
        var users = await userWorker.GetByIdsAsync([id], cancellationToken);
        var user = users.FirstOrDefault() ?? throw new McpException($"No cached user with ID {id}.");
        return new TextResourceContents
        {
            Uri = UriPrefix + Uri.EscapeDataString(user.UserId),
            MimeType = MimeType,
            Text = JsonSerializer.Serialize(UserDetails.From(user), McpJsonUtilities.DefaultOptions)
        };
    }

    /// <summary>Accepts a bare user ID or a <c>spect://users/{userId}</c> URI.</summary>
    public static string ParseUserId(string? value)
    {
        var id = value?.Trim() ?? string.Empty;
        if (id.StartsWith(UriPrefix, StringComparison.OrdinalIgnoreCase))
        {
            id = Uri.UnescapeDataString(id[UriPrefix.Length..]).Trim();
        }

        return id.Length > 0 ? id : throw new McpException("userId is required.");
    }
}

/// <summary>
/// Completion (<c>completion/complete</c>) of user IDs, for the <c>userId</c> of the <c>spect://users/{userId}</c>
/// resource and of the <c>user</c> prompt: the typed text is searched like <c>search_users</c>, and the IDs of the
/// matches are offered.
/// </summary>
public static class UserCompletion
{
    private const int MaxValues = 20;

    public static async ValueTask<CompleteResult> CompleteAsync(RequestContext<CompleteRequestParams> context,
        CancellationToken cancellationToken)
    {
        var request = context.Params;
        var isUserArgument = request?.Argument.Name == "userId" && request.Ref switch
        {
            ResourceTemplateReference resource => resource.Uri == UserResources.UriTemplate,
            PromptReference prompt => prompt.Name == UserPrompts.UserPromptName,
            _ => false
        };
        var value = request?.Argument.Value?.Trim() ?? string.Empty;
        if (!isUserArgument || value.Length == 0)
        {
            return new CompleteResult { Completion = new Completion { Values = [] } };
        }

        var userWorker = context.Services!.GetRequiredService<UserWorkerApiClient>();
        var users = await userWorker.SearchAsync(value, MaxValues + 1, cancellationToken);
        return new CompleteResult
        {
            Completion = new Completion
            {
                Values = users.Take(MaxValues).Select(user => user.UserId).ToList(),
                HasMore = users.Count > MaxValues
            }
        };
    }
}
