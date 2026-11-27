using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class ForumTools(SpectApiClient spectApi)
{
    [McpServerTool(Name = "get_watched_forums", UseStructuredContent = true, Title = "Get watched forums",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get all Disqus forums watched by Spect, including those whose ingestion is paused (Deactivated). The DisqusId of a forum is the ForumId of comments and threads.")]
    public async Task<IReadOnlyList<WatchedForumDto>> GetWatchedForums(CancellationToken cancellationToken = default)
    {
        var forums = await spectApi.GetWatchedForumsAsync(cancellationToken);
        return forums.Select(WatchedForumDto.From).ToList();
    }

    [McpServerTool(Name = "get_watched_forum", UseStructuredContent = true, Title = "Get watched forum",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get a watched Disqus forum by its Disqus ID. Fails when the forum is not watched.")]
    public async Task<WatchedForumDto> GetWatchedForum(
        [Description("Disqus forum ID (short name), for example the ForumId of a comment or thread.")] string forumId,
        CancellationToken cancellationToken = default)
    {
        var forum = await spectApi.GetWatchedForumAsync(forumId, cancellationToken)
                    ?? throw new ArgumentException($"No watched forum with ID {forumId}.");
        return WatchedForumDto.From(forum);
    }
}
