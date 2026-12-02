using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class ForumCommentTools(IMongoDao mongoDao)
{
    private const int MaxHours = 31 * 24;

    [McpServerTool(Name = "get_forum_comments", UseStructuredContent = true, Title = "Get the last comments of a forum",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get the comments posted in one forum during the last hours (1 hour by default), newest first, and return them to you. " +
                 "Use search_forums to find the forum ID from a name. Truncated is true when more comments than limit were posted in the period: " +
                 "the newest limit are returned. Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; " +
                 "to just show comments to the user, use build_comment_search with forumIds, which lets the client load them.")]
    public async Task<ForumComments> GetForumComments(
        [Description("Disqus forum ID (short name, for example preshaz-1).")] string forumId,
        [Description("Look back this many hours (default 1, at most 744, which is 31 days).")] double lastHours = 1,
        [Description("Maximum number of comments (1-200, default 50).")] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        var forum = forumId?.Trim() ?? string.Empty;
        if (forum.Length == 0)
        {
            throw new ArgumentException("forumId is required: use the Disqus forum ID (search_forums finds it from a name).");
        }

        var hours = Math.Clamp(double.IsFinite(lastHours) ? lastHours : 1, 0.01, MaxHours);
        var take = Math.Clamp(limit, 1, 200);
        var to = DateTime.UtcNow;
        var from = to.AddHours(-hours);

        // The search is newest first, so reading stops at the first comment older than the period.
        var comments = new List<CommentDto>();
        var truncated = false;
        using (var cursor = await mongoDao.SearchCommentsCursored(cancellationToken, CommentSearchTextContains.AND,
                   new HashSet<string>(), new HashSet<string>([forum], StringComparer.Ordinal), [], take + 1,
                   batchSize: take + 1))
        {
            var done = false;
            while (!done && await cursor.MoveNextAsync(cancellationToken))
            {
                foreach (var comment in cursor.Current)
                {
                    if ((comment.CommentBody?.Time ?? default) < from)
                    {
                        done = true;
                        break;
                    }

                    if (comments.Count == take)
                    {
                        truncated = true;
                        done = true;
                        break;
                    }

                    comments.Add(CommentDto.From(comment));
                }
            }
        }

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
