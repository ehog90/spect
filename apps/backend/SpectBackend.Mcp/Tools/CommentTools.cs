using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class CommentTools(IMongoDao mongoDao)
{
    [McpServerTool(Name = "get_comment_count", UseStructuredContent = true, Title = "Get comment count", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Count how many comments a user posted in a time window (at most 31 days). Use either lastHours (for example 5) or from/to, not both. Defaults to the last 24 hours.")]
    public async Task<CommentCount> GetCommentCount(
        [Description("Disqus user ID. Use search_users to find it when only a name is known.")] string userId,
        [Description("Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.")] double? lastHours = null,
        [Description("Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.")] string? to = null,
        CancellationToken cancellationToken = default)
    {
        var (start, end) = TimeRange.Resolve(lastHours, from, to);
        var count = await mongoDao.CountUserCommentsInRangeAsync(cancellationToken, userId, start.UtcDateTime,
            end.UtcDateTime);
        return new CommentCount(userId, start, end, count);
    }

    [McpServerTool(Name = "get_user_comments", UseStructuredContent = true, Title = "Get user comments in a time window", ReadOnly = true,
         Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get the comments a user posted in a time window (at most 31 days), newest first. Use either lastHours (for example 5) or from/to, not both. Defaults to the last 24 hours. Each comment has a DisqusId usable with the comment tools. Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; to just show comments to the user (for example \"show X's last comments\"), use build_comment_search instead, which lets the client load them.")]
    public async Task<IReadOnlyList<CommentDto>> GetUserComments(
        [Description("Disqus user ID. Use search_users to find it when only a name is known.")] string userId,
        [Description("Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.")] double? lastHours = null,
        [Description("Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.")] string? to = null,
        [Description("Maximum number of comments (1-1000, default 100).")] int limit = 100,
        CancellationToken cancellationToken = default)
    {
        var (start, end) = TimeRange.Resolve(lastHours, from, to);
        var comments = await mongoDao.GetUserCommentsInRangeAsync(cancellationToken, userId, start.UtcDateTime,
            end.UtcDateTime, Math.Clamp(limit, 1, 1000));
        return comments.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "get_last_comments", UseStructuredContent = true, Title = "Get last comments", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get a user's most recent comments, newest first. Searches the last 31 days only, so a user with no comments in that period returns an empty list. Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; to just show comments to the user (for example \"show X's last comments\"), use build_comment_search instead, which lets the client load them.")]
    public async Task<IReadOnlyList<CommentDto>> GetLastComments(
        [Description("Disqus user ID. Use search_users to find it when only a name is known.")] string userId,
        [Description("Maximum number of comments (1-100, default 20).")] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var end = DateTime.UtcNow;
        var comments = await mongoDao.GetUserCommentsInRangeAsync(cancellationToken, userId, end.AddDays(-31), end,
            Math.Clamp(limit, 1, 100));
        return comments.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "get_word_cloud", UseStructuredContent = true, Title = "Get word cloud", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the most frequent words in a user's comments in a time window (at most 31 days), as word counts sorted by frequency (ties alphabetical). Use either lastHours (for example 5) or from/to, not both. Defaults to the last 24 hours.")]
    public async Task<IReadOnlyList<WordCount>> GetWordCloud(
        [Description("Disqus user ID. Use search_users to find it when only a name is known.")] string userId,
        [Description("Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.")] double? lastHours = null,
        [Description("Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.")] string? to = null,
        [Description("Reduce words to their Hungarian stem before counting, so inflected forms are merged (default false).")] bool hungarianStem = false,
        [Description("Number of words to return (1-1000, default 100).")] int top = 100,
        CancellationToken cancellationToken = default)
    {
        var (start, end) = TimeRange.Resolve(lastHours, from, to);
        var counts = await mongoDao.GetUserWordCloudInRangeAsync(userId, start.UtcDateTime, end.UtcDateTime,
            hungarianStem, cancellationToken);
        return counts
            .OrderByDescending(pair => pair.Value)
            .ThenBy(pair => pair.Key, StringComparer.Ordinal)
            .Take(Math.Clamp(top, 1, 1000))
            .Select(pair => new WordCount(pair.Key, pair.Value))
            .ToList();
    }

    [McpServerTool(Name = "get_word_cloud_window", UseStructuredContent = true, Title = "Get sliding-window word cloud", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the most frequent words in a user's comments in a window of a given number of days, optionally slid back in time (for example the 5 days that ended 30 days ago). The window may reach at most 365 days into the past (days + offsetDays <= 365). Sorted by frequency (ties alphabetical). Days are whole UTC days and today counts as the newest day.")]
    public async Task<IReadOnlyList<WordCount>> GetWordCloudWindow(
        [Description("Disqus user ID. Use search_users to find it when only a name is known.")] string userId,
        [Description("Window length in days (1-365, default 5).")] int days = 5,
        [Description("How many days the end of the window is moved back from today (0 = the latest days; days + offsetDays must not exceed 365).")] int offsetDays = 0,
        [Description("Reduce words to their Hungarian stem before counting, so inflected forms are merged (default false).")] bool hungarianStem = false,
        [Description("Number of words to return (1-1000, default 100).")] int top = 100,
        CancellationToken cancellationToken = default)
    {
        if (days is < 1 or > 365)
            throw new ArgumentException("days must be between 1 and 365.");
        if (offsetDays < 0 || days + offsetDays > 365)
            throw new ArgumentException($"offsetDays must be between 0 and {365 - days} for days={days}.");

        var cloud = await mongoDao.GetUserSlidingWordCloudAsync(userId, days, offsetDays, hungarianStem,
            cancellationToken);

        // Slide the latest window back by applying the per-day diffs up to the requested offset.
        var counts = new Dictionary<string, int>(cloud.Words, StringComparer.Ordinal);
        foreach (var step in cloud.Steps.Where(step => step.OffsetDays <= offsetDays))
        {
            foreach (var (word, delta) in step.Delta)
            {
                var value = counts.GetValueOrDefault(word) + delta;
                if (value <= 0) counts.Remove(word);
                else counts[word] = value;
            }
        }

        return counts
            .OrderByDescending(pair => pair.Value)
            .ThenBy(pair => pair.Key, StringComparer.Ordinal)
            .Take(Math.Clamp(top, 1, 1000))
            .Select(pair => new WordCount(pair.Key, pair.Value))
            .ToList();
    }

    [McpServerTool(Name = "get_comment_parents", UseStructuredContent = true, Title = "Get comment parents", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the parent chain of a comment, ordered from the top-level root comment down to its direct parent. Returns an empty list for a top-level comment.")]
    public async Task<IReadOnlyList<CommentDto>> GetCommentParents(
        [Description("Disqus comment ID (the DisqusId of a comment returned by another tool).")] string commentId,
        CancellationToken cancellationToken = default)
    {
        var parents = await mongoDao.GetCommentParentsAsync(commentId, cancellationToken)
                      ?? throw new ArgumentException($"No comment with ID {commentId}.");
        return parents.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "get_comment_replies", UseStructuredContent = true, Title = "Get comment replies", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the answer chain below a comment: all replies, nested at any depth, ordered by time (oldest first).")]
    public async Task<IReadOnlyList<CommentDto>> GetCommentReplies(
        [Description("Disqus comment ID (the DisqusId of a comment returned by another tool).")] string commentId,
        [Description("Maximum number of replies (1-1000, default 500).")] int limit = 500,
        CancellationToken cancellationToken = default)
    {
        var replies = await mongoDao.GetCommentRepliesAsync(commentId, Math.Clamp(limit, 1, 1000),
                          cancellationToken)
                      ?? throw new ArgumentException($"No comment with ID {commentId}.");
        return replies.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "get_comment_thread_context", UseStructuredContent = true, Title = "Get comment thread context", ReadOnly = true,
         Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get what else was said in the same thread around a comment: comments posted within the given number of hours before and after the comment, ordered by time (oldest first). Includes the comment itself.")]
    public async Task<IReadOnlyList<CommentDto>> GetCommentThreadContext(
        [Description("Disqus comment ID (the DisqusId of a comment returned by another tool).")] string commentId,
        [Description("Hours before and after the comment time (0-24, default 1).")] double hours = 1,
        [Description("Maximum number of comments (1-1000, default 200).")] int limit = 200,
        CancellationToken cancellationToken = default)
    {
        var context = await mongoDao.GetCommentThreadContextAsync(commentId,
                          TimeSpan.FromHours(Math.Clamp(hours, 0, 24)), Math.Clamp(limit, 1, 1000),
                          cancellationToken)
                      ?? throw new ArgumentException($"No comment with ID {commentId}.");
        return context.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "search_comments", UseStructuredContent = true, Title = "Search comments by content and user",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Search all saved comments by text, author and/or forum, newest first, and return them to you. Give at least one of texts, userIds or forumIds. Texts are matched case-insensitively as plain text anywhere in the comment; they are not regular expressions. Results are paged: pass the returned NextCursor as before for older comments. Searching by text without userIds scans the archive and can be slow, so prefer adding userIds or forumIds when known. Only use it when the user explicitly asks you to read, summarise, analyse or quote the comments; to just show comments to the user (for example \"show X's last comments\"), use build_comment_search instead, which lets the client load them.")]
    public async Task<CommentSearchPage> SearchComments(
        [Description("Texts to look for in the comment body, for example [\"budget\", \"tax\"]. Omit to search by author only.")] string[]? texts = null,
        [Description("When several texts are given: true (default) requires a comment to contain all of them, false requires any of them.")] bool matchAll = true,
        [Description("Only return comments of these Disqus user IDs. Use search_users to find an ID from a name.")] string[]? userIds = null,
        [Description("Only return comments of these Disqus forum IDs.")] string[]? forumIds = null,
        [Description("Maximum number of comments per page (1-100, default 20).")] int limit = 20,
        [Description("NextCursor of the previous page. Omit for the first page.")] string? before = null,
        CancellationToken cancellationToken = default)
    {
        var (textList, userList, forumList) = CleanQuery(texts, userIds, forumIds);

        ChronologyCursor? beforeCursor = null;
        if (!string.IsNullOrEmpty(before) && !ChronologyCursor.TryParse(before, out beforeCursor))
        {
            throw new ArgumentException("before is invalid; pass the NextCursor of the previous page.");
        }

        var patterns = textList.Select(ToPattern).ToList();
        var take = Math.Clamp(limit, 1, 100);
        var comments = await mongoDao.SearchCommentsCursored(cancellationToken,
                matchAll ? CommentSearchTextContains.AND : CommentSearchTextContains.OR,
                userList.ToHashSet(StringComparer.Ordinal), forumList.ToHashSet(StringComparer.Ordinal),
                patterns, take, beforeCursor, batchSize: take)
            .TakeAsync(take, cancellationToken);
        var last = comments.Count == take ? comments[^1].CommentBody : null;
        var nextCursor = last?.DisqusId is null ? null : ChronologyCursor.From(last).Encode();
        return new CommentSearchPage(comments.Select(CommentDto.From).ToList(), nextCursor);
    }

    [McpServerTool(Name = "build_comment_search", UseStructuredContent = true, Title = "Build a comment search for the client",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Build a comment search that the client runs and shows to the user. By default (process false) no comments are loaded and you do not see them. " +
                 "Use it for every request about comments: showing, listing or searching them (\"mutasd\", \"listázd\", \"keress\"), " +
                 "a user's last comments (userIds only), the last comments of a forum (forumIds only), of a user in a forum (both), " +
                 "or comments containing keywords (texts, with matchAll as the AND/OR operator), optionally narrowed by author and forum. " +
                 "Give at least one of texts, userIds or forumIds. Texts are plain keywords, matched case-insensitively anywhere in the comment. " +
                 "Results are always newest first. Returns the normalised query, and with process true also the matching comments.")]
    public async Task<CommentSearchQuery> BuildCommentSearch(
        [Description("Keywords to look for in the comment text, for example [\"budget\", \"tax\"]. Omit to list comments by author and/or forum only.")] string[]? texts = null,
        [Description("When several texts are given: true (default) is AND, a comment must contain all of them; false is OR, any of them.")] bool matchAll = true,
        [Description("Only comments of these Disqus user IDs. Use search_users to find an ID from a name.")] string[]? userIds = null,
        [Description("Only comments of these Disqus forum IDs (DisqusId of get_watched_forums).")] string[]? forumIds = null,
        [Description("How many comments the client shows per page (1-100, default 20). Use the number the user asked for, if any.")] int limit = 20,
        [Description("Leave false. Set true only when the user explicitly asks you to work with the content of the comments: " +
                     "review them (\"nézd át\"), say what they are about (\"miről szólnak\"), summarise, analyse, judge or quote them, look up their context, or answer a question about what they say. " +
                     "Showing, listing or searching comments is never a reason to set it. When true, the matching comments are returned to you.")]
        bool process = false,
        CancellationToken cancellationToken = default)
    {
        var (textList, userList, forumList) = CleanQuery(texts, userIds, forumIds);
        var matchMode = matchAll ? CommentSearchTextContains.AND : CommentSearchTextContains.OR;
        var take = Math.Clamp(limit, 1, 100);
        IReadOnlyList<CommentDto>? comments = null;
        if (process)
        {
            var found = await mongoDao.SearchCommentsCursored(cancellationToken, matchMode,
                    userList.ToHashSet(StringComparer.Ordinal), forumList.ToHashSet(StringComparer.Ordinal),
                    textList.Select(ToPattern).ToList(), take, batchSize: take)
                .TakeAsync(take, cancellationToken);
            comments = found.Select(CommentDto.From).ToList();
        }

        return new CommentSearchQuery(matchMode.ToString(), textList, userList, forumList, take, comments);
    }

    private static (List<string> Texts, List<string> UserIds, List<string> ForumIds) CleanQuery(string[]? texts,
        string[]? userIds, string[]? forumIds)
    {
        var textList = Clean(texts);
        var userList = Clean(userIds);
        var forumList = Clean(forumIds);
        if (textList.Count == 0 && userList.Count == 0 && forumList.Count == 0)
        {
            throw new ArgumentException("Give at least one of texts, userIds or forumIds.");
        }

        if (textList.Count > 10)
        {
            throw new ArgumentException("At most 10 texts are allowed.");
        }

        return (textList, userList, forumList);
    }

    // The DAO matches texts as regular expressions between slashes; escape them to search for plain text.
    private static string ToPattern(string text) =>
        System.Text.RegularExpressions.Regex.Escape(text).Replace("/", "\\/");

    private static List<string> Clean(string[]? values) =>
        (values ?? []).Where(value => !string.IsNullOrWhiteSpace(value)).Select(value => value.Trim())
        .Distinct(StringComparer.Ordinal).ToList();
}
