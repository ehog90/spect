using System.Text.Json.Serialization;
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
        [Description("Set true when you read the comments only to find places (háromszögelés, triangulation): quoted lines, links and HTML are removed, texts are cut at 1500 characters, and comments with no text left (only a picture or a link) are left out and counted in Skipped. Leave false to get the full text.")] bool forGeolocation = false,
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
        var (compact, used, skipped) = Compact(found.Take(take), withThread: true, forGeolocation);
        // For places only the id, time and text matter: no thread titles, author names or author IDs (the chat takes
        // the author from the comment ID), which saves tokens on every comment.
        return new ForumComments(forum, from, to, truncated, skipped,
            forGeolocation ? [] : CompactComment.Threads(used), forGeolocation ? [] : CompactComment.Authors(used), compact);
    }

    /// <summary>
    /// The compact comments. With <paramref name="forGeolocation"/> the texts are cleaned (see
    /// <see cref="CommentTextCleaner"/>) and comments with nothing left to read are dropped and counted.
    /// </summary>
    private static (List<CompactComment> Compact, List<SpectBackend.Entities.Mongo.Comment> Used, int Skipped) Compact(
        IEnumerable<SpectBackend.Entities.Mongo.Comment> comments, bool withThread, bool forGeolocation)
    {
        var compact = new List<CompactComment>();
        var used = new List<SpectBackend.Entities.Mongo.Comment>();
        var skipped = 0;
        foreach (var comment in comments)
        {
            var item = CompactComment.From(comment, withThread, forGeolocation);
            if (forGeolocation && item.Text is null)
            {
                skipped++;
                continue;
            }

            compact.Add(item);
            used.Add(comment);
        }

        return (compact, used, skipped);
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
        [Description("Set true when you read the comments only to find places (háromszögelés, triangulation): quoted lines, links and HTML are removed, texts are cut at 1500 characters, and comments with no text left are left out and counted in Skipped. Leave false to get the full text.")] bool forGeolocation = false,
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
            return new ForumThreadComments(forum, null, 0, new Dictionary<string, string>(), []);
        }

        var comments = await mongoDao.GetLastThreadCommentsAsync(thread.ThreadId, Math.Clamp(limit, 1, 200),
            cancellationToken);
        var (compact, used, skipped) = Compact(comments, withThread: false, forGeolocation);
        return new ForumThreadComments(forum, ThreadDto.From(thread), skipped,
            forGeolocation ? [] : CompactComment.Authors(used), compact);
    }
}

[Description("The comments of a forum in a period, in a compact form: names and thread titles are listed once, not on every comment.")]
public sealed record ForumComments(
    [property: Description("Disqus forum ID.")] string ForumId,
    [property: Description("Start of the period, UTC, ISO 8601.")] DateTime From,
    [property: Description("End of the period (now), UTC, ISO 8601.")] DateTime To,
    [property: Description("True when the period had more comments than limit; the newest ones are returned.")] bool Truncated,
    [property: Description("Comments left out because no text was left to read (forGeolocation only); 0 otherwise.")] int Skipped,
    [property: Description("Title of each thread that appears in Comments, by ThreadId.")] IReadOnlyDictionary<string, string> Threads,
    [property: Description("Display name of each author that appears in Comments, by AuthorUserId.")] IReadOnlyDictionary<string, string> Authors,
    [property: Description("The comments, newest first.")] IReadOnlyList<CompactComment> Comments);

[Description("The newest thread of a forum and its latest comments, in a compact form.")]
public sealed record ForumThreadComments(
    [property: Description("Disqus forum ID.")] string ForumId,
    [property: Description("The newest thread of the forum; null when the forum has none.")] ThreadDto? Thread,
    [property: Description("Comments left out because no text was left to read (forGeolocation only); 0 otherwise.")] int Skipped,
    [property: Description("Display name of each author that appears in Comments, by AuthorUserId.")] IReadOnlyDictionary<string, string> Authors,
    [property: Description("The thread's latest comments, newest first.")] IReadOnlyList<CompactComment> Comments);

[Description("A comment with only what is needed to read it. Author names and thread titles are in the Authors and Threads lists of the result.")]
public sealed record CompactComment(
    [property: Description("Disqus comment ID (DisqusId).")] string? Id,
    [property: Description("When the comment was posted, ISO 8601.")] DateTime Time,
    [property: Description("Disqus user ID of the author (AuthorUserId); its name is in Authors. Left out with forGeolocation.")] [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? AuthorUserId,
    [property: Description("Disqus thread ID; its title is in Threads. Left out when the whole result is about one thread or with forGeolocation.")] [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ThreadId,
    [property: Description("Raw comment text.")] string? Text,
    [property: Description("Number of saved images attached to the comment. Left out with forGeolocation.")] [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? Images)
{
    public static CompactComment From(SpectBackend.Entities.Mongo.Comment comment, bool withThread,
        bool forGeolocation = false) =>
        new(comment.CommentBody?.DisqusId, comment.CommentBody?.Time ?? default,
            forGeolocation ? null : comment.CommentBody?.Author?.UserId,
            withThread && !forGeolocation ? comment.ThreadBody?.ThreadId : null,
            forGeolocation ? CommentTextCleaner.Clean(comment.CommentBody?.Message?.Raw) : comment.CommentBody?.Message?.Raw,
            forGeolocation ? null : comment.Images?.Count() ?? 0);

    public static Dictionary<string, string> Threads(IEnumerable<SpectBackend.Entities.Mongo.Comment> comments)
    {
        var threads = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var comment in comments)
        {
            if (comment.ThreadBody?.ThreadId is { } id && comment.ThreadBody.Name is { } name)
            {
                threads.TryAdd(id, name);
            }
        }

        return threads;
    }

    public static Dictionary<string, string> Authors(IEnumerable<SpectBackend.Entities.Mongo.Comment> comments)
    {
        var authors = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var comment in comments)
        {
            var author = comment.CommentBody?.Author;
            if (author?.UserId is { } id && (author.DisplayName ?? author.UserName) is { } name)
            {
                authors.TryAdd(id, name);
            }
        }

        return authors;
    }
}
