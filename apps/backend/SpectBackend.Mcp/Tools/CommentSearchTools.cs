using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class CommentSearchTools(IServiceProvider services)
{
    /// <summary>How the text query object works; shared by the comment search tools.</summary>
    internal const string QuerySyntax =
        "The text query is an object with exactly one of: contains (a plain text that must appear anywhere in the " +
        "comment, case-insensitively, also inside a longer word, so a word stem matches its inflected forms; it is " +
        "not an exact match and never a regular expression), not (a node the comment must not match), and (nodes it must all match), or (nodes of which it " +
        "must match at least one). Nodes nest freely. A single contains is a complete query: {\"contains\":\"adó\"}. " +
        "Examples: comments with adó or járulék but without nyugdíj: " +
        "{\"and\":[{\"or\":[{\"contains\":\"adó\"},{\"contains\":\"járulék\"}]},{\"not\":{\"contains\":\"nyugdíj\"}}]}. " +
        "A query of exclusions only (for example {\"not\":{\"contains\":\"autó\"}}) needs userIds or forumIds. " +
        "At most 20 different terms, nested at most 6 levels; each term has 2-100 characters. " +
        "The query is validated and normalised (lower-case terms, NOT pushed down to the terms, nested groups " +
        "flattened, duplicates removed) before the database is queried.";

    [McpServerTool(Name = "build_comment_search", UseStructuredContent = true, Title = "Build a comment search for the client",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Build a comment search that the client runs and shows to the user. By default (process false) no comments are loaded and you do not see them. " +
                 "Use it for every request about comments: showing, listing or searching them (\"mutasd\", \"listázd\", \"keress\"), " +
                 "a user's last comments (userIds only), the last comments of a forum (forumIds only), of a user in a forum (both), " +
                 "or comments by their text (query), optionally narrowed by author and forum. All criteria are optional: without any (\"mutasd a legutóbbi kommenteket\"), the client lists the newest comments of all forums. " +
                 QuerySyntax + " " +
                 "When the user asks for comments about a topic (for example \"autistázó kommentek\"), build the query yourself from several stems and related words in an or " +
                 "(for example {\"or\":[{\"contains\":\"autis\"},{\"contains\":\"autiz\"},{\"contains\":\"asperger\"}]}), without loading any comments; avoid terms so short or general that they match unrelated words. " +
                 "Results are always newest first. Returns the normalised query, and with process true also the matching comments.")]
    public async Task<CommentSearchQuery> BuildCommentSearch(
        [Description("Text query object (contains / not / and / or), see the tool description. Omit it (or pass {}) to list comments by author and/or forum only, or the newest comments of all forums.")] CommentTextQueryNode? query = null,
        [Description("Only comments of these Disqus user IDs. Use search_users to find an ID from a name.")] string[]? userIds = null,
        [Description("Only comments of these Disqus forum IDs (DisqusId of get_watched_forums).")] string[]? forumIds = null,
        [Description("How many comments the client shows per page (1-100, default 20). Use the number the user asked for, if any.")] int limit = 20,
        [Description("Leave false. Set true only when the user explicitly asks you to work with the content of the comments: " +
                     "review them (\"nézd át\"), say what they are about (\"miről szólnak\"), summarise, analyse, judge or quote them, look up their context, or answer a question about what they say. " +
                     "Showing, listing or searching comments is never a reason to set it. When true, the matching comments are returned to you.")]
        bool process = false,
        CancellationToken cancellationToken = default)
    {
        var (textQuery, userList, forumList) =
            CommentTools.ResolveCriteria(query, texts: null, matchAll: true, userIds, forumIds);
        var take = Math.Clamp(limit, 1, 100);
        IReadOnlyList<CommentDto>? comments = null;
        if (process)
        {
            // Resolved only here, so building a query never needs the database.
            var mongoDao = services.GetRequiredService<IMongoDao>();
            var found = await mongoDao.SearchCommentsCursored(cancellationToken, CommentSearchTextContains.AND,
                    userList.ToHashSet(StringComparer.Ordinal), forumList.ToHashSet(StringComparer.Ordinal),
                    [], take, batchSize: take, textQuery: textQuery)
                .TakeAsync(take, cancellationToken);
            comments = found.Select(CommentDto.From).ToList();
        }

        return new CommentSearchQuery(textQuery?.Normalized, userList, forumList, take, comments);
    }

    [McpServerTool(Name = "build_regoring_search", UseStructuredContent = true, Title = "Build a regoring search for the client",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Build a regoring search that the client runs and shows to the user. Regorings are comments that mention the watched regor keywords; Spect saves them separately. A bare \"regor\" in a request (\"regor szófelhője\", \"regor kommentjei\") is the user called regor, not a regoring: find that user with search_users and do not use this tool. Only the words regorozás / regorozott / regoring mean regorings. " +
                 "By default (process false) no regorings are loaded and you do not see them. " +
                 "Use it for every request about regorings: showing, listing or searching them, a user's regorings (userIds only), the regorings of a forum (forumIds only), or regorings by their text (query). " +
                 "All criteria are optional: without any, the client lists the newest regorings of all forums. " +
                 QuerySyntax + " " +
                 "Results are always newest first. Returns the normalised query, and with process true also the matching regorings.")]
    public async Task<CommentSearchQuery> BuildRegoringSearch(
        [Description("Text query object (contains / not / and / or), see the tool description. Omit it (or pass {}) to list regorings by author and/or forum only, or the newest regorings of all forums.")] CommentTextQueryNode? query = null,
        [Description("Only regorings of these Disqus user IDs. Use search_users to find an ID from a name.")] string[]? userIds = null,
        [Description("Only regorings of these Disqus forum IDs (DisqusId of get_watched_forums).")] string[]? forumIds = null,
        [Description("How many regorings the client shows per page (1-100, default 20). Use the number the user asked for, if any.")] int limit = 20,
        [Description("Leave false. Set true only when the user explicitly asks you to work with the content of the regorings (review, summarise, analyse, quote them). Showing, listing or searching them is never a reason to set it. When true, the matching regorings are returned to you.")]
        bool process = false,
        CancellationToken cancellationToken = default)
    {
        var (textQuery, userList, forumList) =
            CommentTools.ResolveCriteria(query, texts: null, matchAll: true, userIds, forumIds);
        var take = Math.Clamp(limit, 1, 100);
        IReadOnlyList<CommentDto>? regorings = null;
        if (process)
        {
            var mongoDao = services.GetRequiredService<IMongoDao>();
            var found = await mongoDao.SearchRegoringsCursored(cancellationToken, CommentSearchTextContains.AND,
                    userList.ToHashSet(StringComparer.Ordinal), forumList.ToHashSet(StringComparer.Ordinal),
                    [], take, batchSize: take, textQuery: textQuery)
                .TakeAsync(take, cancellationToken);
            regorings = found.Select(CommentDto.From).ToList();
        }

        return new CommentSearchQuery(textQuery?.Normalized, userList, forumList, take, regorings);
    }
}
