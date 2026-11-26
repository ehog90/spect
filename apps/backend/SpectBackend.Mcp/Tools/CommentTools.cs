using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class CommentTools(SpectApiClient spectApi)
{
    [McpServerTool(Name = "get_comment_count"),
     Description("Count how many comments a user posted in a time window. Use lastHours (for example 5) or from/to. Defaults to the last 24 hours.")]
    public async Task<CommentCount> GetCommentCount(
        [Description("Disqus user ID.")] string userId,
        [Description("Look back this many hours from now. Ignored when from or to is given.")] double? lastHours = null,
        [Description("Window start, ISO 8601, for example 2026-11-26T10:00:00Z.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now.")] string? to = null,
        CancellationToken cancellationToken = default)
    {
        var (start, end) = TimeRange.Resolve(lastHours, from, to);
        var count = await spectApi.CountCommentsInRangeAsync(userId, start, end, cancellationToken);
        return new CommentCount(userId, start, end, count);
    }

    [McpServerTool(Name = "get_user_comments"),
     Description("Get the comments a user posted in a time window, newest first. Use lastHours (for example 5) or from/to. Defaults to the last 24 hours.")]
    public async Task<IReadOnlyList<CommentDto>> GetUserComments(
        [Description("Disqus user ID.")] string userId,
        [Description("Look back this many hours from now. Ignored when from or to is given.")] double? lastHours = null,
        [Description("Window start, ISO 8601, for example 2026-11-26T10:00:00Z.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now.")] string? to = null,
        [Description("Maximum number of comments (1-1000, default 100).")] int limit = 100,
        CancellationToken cancellationToken = default)
    {
        var (start, end) = TimeRange.Resolve(lastHours, from, to);
        var comments = await spectApi.GetCommentsInRangeAsync(userId, start, end,
            Math.Clamp(limit, 1, 1000), cancellationToken);
        return comments.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "get_last_comments"),
     Description("Get a user's most recent comments, newest first. Searches the last 31 days.")]
    public async Task<IReadOnlyList<CommentDto>> GetLastComments(
        [Description("Disqus user ID.")] string userId,
        [Description("Maximum number of comments (1-100, default 20).")] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var end = DateTimeOffset.UtcNow;
        var comments = await spectApi.GetCommentsInRangeAsync(userId, end.AddDays(-31), end,
            Math.Clamp(limit, 1, 100), cancellationToken);
        return comments.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "get_word_cloud"),
     Description("Get the most frequent words in a user's comments in a time window, as word counts sorted by frequency. Use lastHours (for example 5) or from/to. Defaults to the last 24 hours.")]
    public async Task<IReadOnlyList<WordCount>> GetWordCloud(
        [Description("Disqus user ID.")] string userId,
        [Description("Look back this many hours from now. Ignored when from or to is given.")] double? lastHours = null,
        [Description("Window start, ISO 8601, for example 2026-11-26T10:00:00Z.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now.")] string? to = null,
        [Description("Apply Hungarian stemming before counting (default false).")] bool hungarianStem = false,
        [Description("Number of words to return (1-1000, default 100).")] int top = 100,
        CancellationToken cancellationToken = default)
    {
        var (start, end) = TimeRange.Resolve(lastHours, from, to);
        var counts = await spectApi.GetWordCloudInRangeAsync(userId, start, end, hungarianStem, cancellationToken);
        return counts
            .OrderByDescending(pair => pair.Value)
            .ThenBy(pair => pair.Key, StringComparer.Ordinal)
            .Take(Math.Clamp(top, 1, 1000))
            .Select(pair => new WordCount(pair.Key, pair.Value))
            .ToList();
    }

    [McpServerTool(Name = "get_comment_parents"),
     Description("Get the parent chain of a comment, ordered from the top-level root comment down to its direct parent. Returns an empty list for a top-level comment.")]
    public async Task<IReadOnlyList<CommentDto>> GetCommentParents(
        [Description("Disqus comment ID.")] string commentId,
        CancellationToken cancellationToken = default)
    {
        var parents = await spectApi.GetCommentParentsAsync(commentId, cancellationToken);
        return parents.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "get_comment_replies"),
     Description("Get the answer chain below a comment: all replies, nested at any depth, ordered by time.")]
    public async Task<IReadOnlyList<CommentDto>> GetCommentReplies(
        [Description("Disqus comment ID.")] string commentId,
        [Description("Maximum number of replies (1-1000, default 500).")] int limit = 500,
        CancellationToken cancellationToken = default)
    {
        var replies = await spectApi.GetCommentRepliesAsync(commentId, Math.Clamp(limit, 1, 1000),
            cancellationToken);
        return replies.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "get_comment_thread_context"),
     Description("Get what else was said in the same thread around a comment: comments posted within the given number of hours before and after the comment, ordered by time. Includes the comment itself.")]
    public async Task<IReadOnlyList<CommentDto>> GetCommentThreadContext(
        [Description("Disqus comment ID.")] string commentId,
        [Description("Hours before and after the comment time (0-24, default 1).")] double hours = 1,
        [Description("Maximum number of comments (1-1000, default 200).")] int limit = 200,
        CancellationToken cancellationToken = default)
    {
        var context = await spectApi.GetCommentThreadContextAsync(commentId, Math.Clamp(hours, 0, 24),
            Math.Clamp(limit, 1, 1000), cancellationToken);
        return context.Select(CommentDto.From).ToList();
    }
}
