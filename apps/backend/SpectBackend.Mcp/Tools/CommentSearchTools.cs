using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class CommentSearchTools(IServiceProvider services)
{
    [McpServerTool(Name = "build_comment_search", UseStructuredContent = true, Title = "Build a comment search for the client",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Build a comment search that the client runs and shows to the user. By default (process false) no comments are loaded and you do not see them. " +
                 "Use it for every request about comments: showing, listing or searching them (\"mutasd\", \"listázd\", \"keress\"), " +
                 "a user's last comments (userIds only), the last comments of a forum (forumIds only), of a user in a forum (both), " +
                 "or comments containing keywords (texts, with matchAll as the AND/OR operator), optionally narrowed by author and forum. " +
                 "Give at least one of texts, userIds or forumIds. Texts are plain keywords, matched case-insensitively anywhere in the comment. " +
                 "Results are always newest first. Returns the normalised query, and with process true also the matching comments.")]
    public async Task<CommentSearchQuery> BuildCommentSearch(
        [Description("Keywords to look for in the comment text, for example [\"budget\", \"tax\"]. Each is matched case-insensitively as a fragment anywhere in the text, so word stems match their inflected forms. When the user asks for comments about a topic (for example \"autistázó kommentek\"), expand the topic yourself into up to 10 stems and related words (for example [\"autis\", \"autiz\", \"aspergeres\", \"spektrum\"]) with matchAll false, without loading any comments. Avoid fragments so short or general that they match unrelated words. Omit to list comments by author and/or forum only.")] string[]? texts = null,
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
        var (textList, userList, forumList) = CommentTools.CleanQuery(texts, userIds, forumIds);
        var matchMode = matchAll ? CommentSearchTextContains.AND : CommentSearchTextContains.OR;
        var take = Math.Clamp(limit, 1, 100);
        IReadOnlyList<CommentDto>? comments = null;
        if (process)
        {
            // Resolved only here, so building a query never needs the database.
            var mongoDao = services.GetRequiredService<IMongoDao>();
            var found = await mongoDao.SearchCommentsCursored(cancellationToken, matchMode,
                    userList.ToHashSet(StringComparer.Ordinal), forumList.ToHashSet(StringComparer.Ordinal),
                    textList.Select(CommentTools.ToPattern).ToList(), take, batchSize: take)
                .TakeAsync(take, cancellationToken);
            comments = found.Select(CommentDto.From).ToList();
        }

        return new CommentSearchQuery(matchMode.ToString(), textList, userList, forumList, take, comments);
    }
}
