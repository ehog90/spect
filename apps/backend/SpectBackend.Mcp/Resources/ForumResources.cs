using System.ComponentModel;
using System.Text.Json;
using ModelContextProtocol;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using SpectBackend.Interfaces;
using SpectBackend.Mcp.Tools;

namespace SpectBackend.Mcp.Resources;

/// <summary>
/// A watched Disqus forum as an MCP resource: <c>spect://forums/{forumId}</c>, the <see cref="WatchedForumDto"/> of
/// the forum as JSON. Clients find the IDs with completion (<see cref="ForumCompletion"/>) or <c>search_forums</c>.
/// </summary>
[McpServerResourceType]
public sealed class ForumResources(IMongoDao mongoDao)
{
    public const string UriPrefix = "spect://forums/";
    public const string UriTemplate = UriPrefix + "{forumId}";
    public const string MimeType = "application/json";

    [McpServerResource(UriTemplate = UriTemplate, Name = "forum", Title = "Spect forum", MimeType = MimeType),
     Description("A Disqus forum watched by Spect: Disqus ID (the ForumId of comments and threads), name, and whether its ingestion is paused (Deactivated).")]
    public async Task<TextResourceContents> GetForum(
        [Description("Disqus forum ID (short name), for example preshaz-1.")] string forumId,
        CancellationToken cancellationToken = default) =>
        await ReadAsync(mongoDao, forumId, cancellationToken);

    /// <summary>The resource contents of one watched forum (case-insensitive ID); fails when it is not watched.</summary>
    public static async Task<TextResourceContents> ReadAsync(IMongoDao mongoDao, string forumId,
        CancellationToken cancellationToken)
    {
        var id = ParseForumId(forumId);
        var forums = await mongoDao.GetAllWatchedForumsAsync(cancellationToken);
        var forum = forums.FirstOrDefault(f => string.Equals(f.DisqusID, id, StringComparison.OrdinalIgnoreCase))
                    ?? throw new McpException($"No watched forum with ID {id}.");
        return new TextResourceContents
        {
            Uri = UriPrefix + Uri.EscapeDataString(forum.DisqusID),
            MimeType = MimeType,
            Text = JsonSerializer.Serialize(WatchedForumDto.From(forum), McpJsonUtilities.DefaultOptions)
        };
    }

    /// <summary>Accepts a bare forum ID or a <c>spect://forums/{forumId}</c> URI.</summary>
    public static string ParseForumId(string? value)
    {
        var id = value?.Trim() ?? string.Empty;
        if (id.StartsWith(UriPrefix, StringComparison.OrdinalIgnoreCase))
        {
            id = Uri.UnescapeDataString(id[UriPrefix.Length..]).Trim();
        }

        return id.Length > 0 ? id : throw new McpException("forumId is required.");
    }
}

/// <summary>
/// Completion (<c>completion/complete</c>) of forum IDs, for the <c>forumId</c> of the <c>spect://forums/{forumId}</c>
/// resource and of the <c>forum</c> prompt: the watched forums whose name or ID contains the typed text (ignoring case
/// and accents), active ones first. An empty text offers all watched forums.
/// </summary>
public static class ForumCompletion
{
    private const int MaxValues = 50;

    public static bool Handles(CompleteRequestParams? request) =>
        request?.Argument.Name == "forumId" && request.Ref switch
        {
            ResourceTemplateReference resource => resource.Uri == ForumResources.UriTemplate,
            PromptReference prompt => prompt.Name == ForumPrompts.ForumPromptName,
            _ => false
        };

    public static async ValueTask<CompleteResult> CompleteAsync(RequestContext<CompleteRequestParams> context,
        CancellationToken cancellationToken)
    {
        var wanted = ForumTools.Fold(context.Params?.Argument.Value);
        var mongoDao = context.Services!.GetRequiredService<IMongoDao>();
        var forums = (await mongoDao.GetAllWatchedForumsAsync(cancellationToken))
            .Where(forum => !string.IsNullOrEmpty(forum.DisqusID) &&
                            (wanted.Length == 0 ||
                             ForumTools.Fold(forum.Name).Contains(wanted, StringComparison.Ordinal) ||
                             ForumTools.Fold(forum.DisqusID).Contains(wanted, StringComparison.Ordinal)))
            .OrderBy(forum => forum.Deactivated)
            .ThenBy(forum => forum.Name, StringComparer.CurrentCultureIgnoreCase)
            .ToList();
        return new CompleteResult
        {
            Completion = new Completion
            {
                Values = forums.Take(MaxValues).Select(forum => forum.DisqusID).ToList(),
                HasMore = forums.Count > MaxValues
            }
        };
    }
}

/// <summary>
/// The <c>completion/complete</c> handler of the server: forum IDs (<see cref="ForumCompletion"/>), else user IDs
/// (<see cref="UserCompletion"/>).
/// </summary>
public static class Completions
{
    public static ValueTask<CompleteResult> CompleteAsync(RequestContext<CompleteRequestParams> context,
        CancellationToken cancellationToken) =>
        ForumCompletion.Handles(context.Params)
            ? ForumCompletion.CompleteAsync(context, cancellationToken)
            : UserCompletion.CompleteAsync(context, cancellationToken);
}
