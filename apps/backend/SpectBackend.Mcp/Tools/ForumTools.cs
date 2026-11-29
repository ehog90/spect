using System.ComponentModel;
using System.Globalization;
using System.Text;
using ModelContextProtocol.Server;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class ForumTools(IMongoDao mongoDao)
{
    [McpServerTool(Name = "get_watched_forums", UseStructuredContent = true, Title = "Get watched forums",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get all Disqus forums watched by Spect, including those whose ingestion is paused (Deactivated). The DisqusId of a forum is the ForumId of comments and threads.")]
    public async Task<IReadOnlyList<WatchedForumDto>> GetWatchedForums(CancellationToken cancellationToken = default)
    {
        var forums = await mongoDao.GetAllWatchedForumsAsync(cancellationToken);
        return forums.Select(WatchedForumDto.From).ToList();
    }

    [McpServerTool(Name = "get_watched_forum", UseStructuredContent = true, Title = "Get watched forum",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get a watched Disqus forum by its Disqus ID. Fails when the forum is not watched.")]
    public async Task<WatchedForumDto> GetWatchedForum(
        [Description("Disqus forum ID (short name), for example the ForumId of a comment or thread.")] string forumId,
        CancellationToken cancellationToken = default)
    {
        var forum = await mongoDao.GetWatchedForumAsync(forumId, cancellationToken)
                    ?? throw new ArgumentException($"No watched forum with ID {forumId}.");
        return WatchedForumDto.From(forum);
    }

    [McpServerTool(Name = "search_forums", UseStructuredContent = true, Title = "Search active forums by name",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Find the active watched forums (those still ingested; forums whose ingestion is paused are left out) whose name or Disqus ID contains the text, ignoring case and accents: " +
                 "\"présház\" and \"preshaz\" both find the forum Présház with DisqusId preshaz-1. Use it to get the forum ID from a forum name. Without a name, all active forums are returned.")]
    public async Task<IReadOnlyList<WatchedForumDto>> SearchForums(
        [Description("Part of the forum name or Disqus ID, for example \"présház\". Omit to list all active forums.")] string? name = null,
        CancellationToken cancellationToken = default)
    {
        var forums = await mongoDao.GetActiveWatchedForumsAsync(cancellationToken);
        var wanted = Fold(name);
        return forums
            .Where(forum => !forum.Deactivated &&
                            (wanted.Length == 0 || Fold(forum.Name).Contains(wanted, StringComparison.Ordinal) ||
                             Fold(forum.DisqusID).Contains(wanted, StringComparison.Ordinal)))
            .OrderBy(forum => forum.Name, StringComparer.CurrentCultureIgnoreCase)
            .Select(WatchedForumDto.From)
            .ToList();
    }

    /// <summary>Lower-case, trimmed and without accents, so "Présház" and "preshaz" compare equal.</summary>
    internal static string Fold(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return "";
        }

        var decomposed = text.Trim().Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(decomposed.Length);
        foreach (var c in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
            {
                builder.Append(c);
            }
        }

        return builder.ToString().Normalize(NormalizationForm.FormC).ToLowerInvariant();
    }
}
