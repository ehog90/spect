using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class ThreadTools(IMongoDao mongoDao)
{
    [McpServerTool(Name = "get_last_threads", UseStructuredContent = true, Title = "Get last threads", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the threads that received comments within the last hours (at most 7 days), optionally filtered by a title/slug text. Defaults to the last 24 hours.")]
    public async Task<IReadOnlyList<ThreadDto>> GetLastThreads(
        [Description("Look back this many hours from now (1-168, default 24).")] int hours = 24,
        [Description("Optional text to match against the thread title or slug.")] string? search = null,
        [Description("Maximum number of threads (1-100, default 20).")] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var window = TimeSpan.FromHours(Math.Clamp(hours, 1, 168));
        var take = Math.Clamp(limit, 1, 100);
        var threads = string.IsNullOrWhiteSpace(search)
            ? await mongoDao.GetLastThreadsAsync(cancellationToken, window, take)
            : await mongoDao.GetLastThreadsFilteredAsync(cancellationToken, window, search, take);
        return threads.Select(ThreadDto.From).ToList();
    }

    [McpServerTool(Name = "get_threads_today", UseStructuredContent = true, Title = "Get threads active today", ReadOnly = true,
         Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get the threads that received comments today (since 00:00 UTC), optionally filtered by a title/slug text.")]
    public async Task<IReadOnlyList<ThreadDto>> GetThreadsToday(
        [Description("Optional text to match against the thread title or slug.")] string? search = null,
        [Description("Maximum number of threads (1-100, default 20).")] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var take = Math.Clamp(limit, 1, 100);
        var threads = string.IsNullOrWhiteSpace(search)
            ? await mongoDao.GetLastThreadsTodayAsync(cancellationToken, take)
            : await mongoDao.GetLastThreadsTodayFilteredAsync(cancellationToken, search, take);
        return threads.Select(ThreadDto.From).ToList();
    }

    [McpServerTool(Name = "get_forum_threads", UseStructuredContent = true, Title = "Get last threads of a forum",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get the newest threads of one forum, regardless of age, newest first by creation time. Use get_watched_forums to find a forum ID from its name. For older threads pass the Created of the last returned thread as before.")]
    public async Task<IReadOnlyList<ThreadDto>> GetForumThreads(
        [Description("Disqus forum ID (short name), the DisqusId of get_watched_forums.")] string forumId,
        [Description("Maximum number of threads (1-100, default 20).")] int limit = 20,
        [Description("Only threads created before this time, ISO 8601. Omit for the newest threads.")] string? before = null,
        CancellationToken cancellationToken = default)
    {
        DateTimeOffset? cutoff = null;
        if (!string.IsNullOrWhiteSpace(before))
        {
            cutoff = DateTimeOffset.TryParse(before, System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.AssumeUniversal, out var parsed)
                ? parsed
                : throw new ArgumentException("before must be an ISO 8601 date-time.");
        }

        var threads = await mongoDao.GetLastThreadsOfForumAsync(forumId, Math.Clamp(limit, 1, 100),
            cutoff?.UtcDateTime, cancellationToken);
        return threads.Select(ThreadDto.From).ToList();
    }

    [McpServerTool(Name = "search_threads", UseStructuredContent = true, Title = "Search threads by title", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Search all saved threads, regardless of age, by title or slug text. Use get_last_threads with search instead to limit the search to recently active threads.")]
    public async Task<IReadOnlyList<ThreadDto>> SearchThreads(
        [Description("Text to match against the thread title or slug.")] string searchString,
        [Description("Maximum number of threads (1-100, default 20).")] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(searchString))
        {
            throw new ArgumentException("searchString must not be empty.");
        }

        var threads = await mongoDao.SearchThreadAsync(searchString, Math.Clamp(limit, 1, 100), cancellationToken);
        return threads.Select(ThreadDto.From).ToList();
    }

    [McpServerTool(Name = "get_thread_stats", UseStructuredContent = true, Title = "Get thread activity", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the activity of a thread over time as 10-minute windows with comment and vote counts, oldest first. Windows without activity are omitted. Fails when the thread does not exist.")]
    public async Task<IReadOnlyList<ThreadActivityPoint>> GetThreadStats(
        [Description("Disqus thread ID (the ThreadId of a thread or comment returned by another tool).")] string threadId,
        [Description("Look back this many hours from now (1-168, default 24).")] int hours = 24,
        CancellationToken cancellationToken = default)
    {
        var thread = await mongoDao.GetThreadAsync(threadId, cancellationToken)
                     ?? throw new ArgumentException($"No thread with ID {threadId}.");
        var points = thread.GetStatPoints(DateTime.UtcNow.AddHours(-Math.Clamp(hours, 1, 168)));
        return points.Select(p => new ThreadActivityPoint(p.Bucket, p.Comments, p.Votes)).ToList();
    }

    [McpServerTool(Name = "get_thread_comments", UseStructuredContent = true, Title = "Get thread comments", ReadOnly = true,
         Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get the comments of a thread page by page, newest top-level comments first, with every reply nested under its parent (flattened depth-first, see Depth and ParentDisqusId). The first page also lists all participants. Pass the returned NextCursor to fetch the next page. Fails when the thread does not exist.")]
    public async Task<ThreadCommentsPage> GetThreadComments(
        [Description("Disqus thread ID (the ThreadId of a thread or comment returned by another tool).")] string threadId,
        [Description("Number of top-level comments per page, replies not counted (1-200, default 50).")] int limit = 50,
        [Description("NextCursor of the previous page. Omit for the first page.")] string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        ChronologyCursor? after = null;
        if (!string.IsNullOrEmpty(cursor) && !ChronologyCursor.TryParse(cursor, out after))
        {
            throw new ArgumentException("cursor is invalid; pass the NextCursor of the previous page.");
        }

        var view = await mongoDao.GetChronologyPageAsync(threadId, Math.Clamp(limit, 1, 200), after,
                       cancellationToken)
                   ?? throw new ArgumentException($"No thread with ID {threadId}.");
        return ThreadCommentsPage.From(view);
    }

    [McpServerTool(Name = "get_forum_last_thread_text", UseStructuredContent = true,
         Title = "Get the newest thread of a forum as compact text", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the whole newest thread of one forum (the most recently created, as get_forum_threads lists it) as one compact plain text, the cheapest way to read a thread: a short header, then one line per comment, \"[time] author: message\", oldest first, replies indented by two spaces per level under the comment they answer. No IDs or metadata per comment. " +
                 "Use this when the user asks you to analyse, summarise or quote the latest thread of a forum, for example \"analyse the latest thread of Présház\"; use search_forums to find the forum ID from a name (Présház is preshaz-1). " +
                 "Times are UTC. Text is null when the forum has no saved thread. Prefer it to get_forum_last_thread_comments and get_thread_comments for reading a whole thread.")]
    public async Task<ThreadText> GetForumLastThreadText(
        [Description("Disqus forum ID (short name, for example preshaz-1).")] string forumId,
        CancellationToken cancellationToken = default)
    {
        var forum = forumId?.Trim() ?? string.Empty;
        if (forum.Length == 0)
        {
            throw new ArgumentException("forumId is required: use the Disqus forum ID (search_forums finds it from a name).");
        }

        var thread = (await mongoDao.GetLastThreadsOfForumAsync(forum, 1, null, cancellationToken)).FirstOrDefault();
        return thread is null
            ? new ThreadText(forum, null, null, 0)
            : await BuildTextAsync(thread, cancellationToken);
    }

    [McpServerTool(Name = "get_thread_text", UseStructuredContent = true, Title = "Get a thread as compact text",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Get the whole of one thread as one compact plain text: a short header, then one line per comment, \"[time] author: message\", oldest first, replies indented by two spaces per level under the comment they answer. No IDs or metadata per comment. The cheapest way to read a whole thread; times are UTC. Fails when the thread does not exist. " +
                 "Use it when the user asks you to analyse, summarise or quote a thread; for the newest thread of a forum use get_forum_last_thread_text.")]
    public async Task<ThreadText> GetThreadText(
        [Description("Disqus thread ID (the ThreadId of a thread or comment returned by another tool).")] string threadId,
        CancellationToken cancellationToken = default)
    {
        var thread = await mongoDao.GetThreadAsync(threadId, cancellationToken)
                     ?? throw new ArgumentException($"No thread with ID {threadId}.");
        return await BuildTextAsync(thread, cancellationToken);
    }

    private async Task<ThreadText> BuildTextAsync(SpectBackend.Entities.Mongo.SavedThread thread,
        CancellationToken cancellationToken)
    {
        var comments = await mongoDao.GetCommentsForThreadAsync(thread.ThreadId, thread.Created, cancellationToken);
        var export = ThreadChronologyText.Build(thread, thread.ThreadId, comments, DateTime.UtcNow);
        return new ThreadText(thread.ForumId ?? string.Empty, thread.ThreadId, export.Text, comments.Count);
    }
}

[Description("A whole thread as compact text.")]
public sealed record ThreadText(
    [property: Description("Disqus forum ID.")] string ForumId,
    [property: Description("Disqus thread ID. Null when the forum has no saved thread.")] string? ThreadId,
    [property: Description("The thread as plain text: header, then \"[time] author: message\" lines, replies indented. Null when the forum has no saved thread.")] string? Text,
    [property: Description("Number of comments in the thread.")] int CommentCount);
