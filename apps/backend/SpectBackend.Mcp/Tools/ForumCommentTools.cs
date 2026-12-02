using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class ForumCommentTools(IMongoDao mongoDao)
{
    private const int MaxHours = 31 * 24;

    [McpServerTool(Name = "get_forum_comments", UseStructuredContent = true, Title = "Get the last comments of a forum",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get the comments posted in one forum during the last hours (the last hour, at most 200 comments, when lastHours is omitted), newest first, and return them to you. With lastHours the number of comments is not capped (up to 31 days), so pass limit when only the newest few are needed. " +
                 "Use search_forums to find the forum ID from a name. Truncated is true when more comments than limit were posted in the period: " +
                 "the newest limit are returned. Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; " +
                 "to just show comments to the user, use build_comment_search with forumIds, which lets the client load them.")]
    public async Task<ForumComments> GetForumComments(
        [Description("Disqus forum ID (short name, for example preshaz-1).")] string forumId,
        [Description("Look back this many hours (at most 744, which is 31 days). Omit it for the last hour, with at most 200 comments. When you give it, the number of comments is not capped.")] double? lastHours = null,
        [Description("Maximum number of comments. Without lastHours: 1-200, default 50. With lastHours: no upper limit, and all comments of the period are returned when omitted.")] int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var forum = forumId?.Trim() ?? string.Empty;
        if (forum.Length == 0)
        {
            throw new ArgumentException("forumId is required: use the Disqus forum ID (search_forums finds it from a name).");
        }

        // A period given by the caller is the bound; only the default one-hour window is capped by a count.
        var periodGiven = lastHours is { } given && double.IsFinite(given);
        var hours = periodGiven ? Math.Clamp(lastHours!.Value, 0.01, MaxHours) : 1;
        var take = periodGiven
            ? limit is { } asked ? Math.Max(asked, 1) : int.MaxValue
            : Math.Clamp(limit ?? 50, 1, 200);
        var to = DateTime.UtcNow;
        var from = to.AddHours(-hours);

        // One more than asked, to tell whether the period had more comments than the limit (0 reads them all).
        var capped = take != int.MaxValue;
        var found = await mongoDao.GetForumCommentsSinceAsync(forum, from, capped ? take + 1 : 0, cancellationToken);
        var truncated = capped && found.Count > take;
        var comments = found.Take(take).Select(CommentDto.From).ToList();

        return new ForumComments(forum, from, to, truncated, comments);
    }

    [McpServerTool(Name = "get_forum_last_thread_comments", UseStructuredContent = true,
         Title = "Get the last comments of a forum's newest thread", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the newest thread of one forum (the most recently created, as get_forum_threads lists it) and its most recent comments, newest first, replies included. " +
                 "Use search_forums to find the forum ID from a name. Thread is null when the forum has no saved thread. " +
                 "Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; to just show comments to the user, use build_comment_search.")]
    public async Task<ForumThreadComments> GetForumLastThreadComments(
        [Description("Disqus forum ID (short name, for example preshaz-1).")] string forumId,
        [Description("Maximum number of comments (1-200, default 50).")] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        var forum = forumId?.Trim() ?? string.Empty;
        if (forum.Length == 0)
        {
            throw new ArgumentException("forumId is required: use the Disqus forum ID (search_forums finds it from a name).");
        }

        var thread = (await mongoDao.GetLastThreadsOfForumAsync(forum, 1, null, cancellationToken)).FirstOrDefault();
        if (thread is null)
        {
            return new ForumThreadComments(forum, null, []);
        }

        var comments = await mongoDao.GetLastThreadCommentsAsync(thread.ThreadId, Math.Clamp(limit, 1, 200),
            cancellationToken);
        return new ForumThreadComments(forum, ThreadDto.From(thread), comments.Select(CommentDto.From).ToList());
    }
}

[Description("The comments of a forum in a period.")]
public sealed record ForumComments(
    [property: Description("Disqus forum ID.")] string ForumId,
    [property: Description("Start of the period, UTC, ISO 8601.")] DateTime From,
    [property: Description("End of the period (now), UTC, ISO 8601.")] DateTime To,
    [property: Description("True when the period had more comments than limit; the newest ones are returned.")] bool Truncated,
    [property: Description("The comments, newest first.")] IReadOnlyList<CommentDto> Comments);

[Description("The newest thread of a forum and its latest comments.")]
public sealed record ForumThreadComments(
    [property: Description("Disqus forum ID.")] string ForumId,
    [property: Description("The newest thread of the forum; null when the forum has none.")] ThreadDto? Thread,
    [property: Description("The thread's latest comments, newest first.")] IReadOnlyList<CommentDto> Comments);
