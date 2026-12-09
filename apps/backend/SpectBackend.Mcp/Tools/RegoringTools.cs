using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class RegoringTools(IMongoDao mongoDao)
{
    private const string RegoringDefinition =
        "Regorings are comments that mention the watched regor keywords; Spect saves them separately from the other comments.";

    [McpServerTool(Name = "get_last_regorings", UseStructuredContent = true, Title = "Get last regorings",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description(RegoringDefinition + " Get the most recent regorings of all users, newest first, optionally limited to one forum. Without days: the last 14 days, at most 200; with days the number of regorings is not capped, so pass limit when only the newest few are needed. Use offset to page through older ones.")]
    public async Task<IReadOnlyList<CommentDto>> GetLastRegorings(
        [Description("Look back this many days (1-365). Omit it for the last 14 days, with at most 200 regorings. When you give it, the number of regorings is not capped.")] int? days = null,
        [Description("Only return regorings of this forum (Disqus forum ID). Omit for all forums.")] string? forumId = null,
        [Description("Maximum number of comments. Without days: 1-200, default 50. With days: no upper limit, and all regorings of the period are returned when omitted.")] int? limit = null,
        [Description("Number of newest comments to skip, for paging (default 0).")] int offset = 0,
        CancellationToken cancellationToken = default)
    {
        // A period the caller gave is the bound, so it is not capped by a count; 0 reads them all.
        var take = days is not null ? limit is { } asked ? Math.Max(asked, 1) : 0 : Math.Clamp(limit ?? 50, 1, 200);
        var comments = await mongoDao.GetLatestRegoringsAsync(cancellationToken,
            TimeSpan.FromDays(Math.Clamp(days ?? 14, 1, 365)), string.IsNullOrWhiteSpace(forumId) ? null : forumId,
            take, Math.Max(offset, 0));
        return comments.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "get_user_regorings", UseStructuredContent = true, Title = "Get regorings by user",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description(RegoringDefinition + " Get the regorings posted by one user, newest first, regardless of age.")]
    public async Task<IReadOnlyList<CommentDto>> GetUserRegorings(
        [Description("Disqus user ID. Use search_users to find it when only a name is known.")] string userId,
        [Description("Maximum number of comments (1-200, default 50).")] int limit = 50,
        CancellationToken cancellationToken = default)
    {
        // The DAO cursor covers all regorings of the user; only the first page is read.
        var comments = await mongoDao.GetRegoringsByUserCursorAsync(cancellationToken, userId)
            .TakeAsync(Math.Clamp(limit, 1, 200), cancellationToken);
        return comments.Select(CommentDto.From).ToList();
    }

    [McpServerTool(Name = "search_regorings", UseStructuredContent = true, Title = "Search regorings by content and user",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description(RegoringDefinition + " Search all saved regorings by text, author and/or forum, newest first, and return them to you. All criteria are optional; without any, the newest regorings of all forums are returned. " +
                 CommentSearchTools.QuerySyntax + " " +
                 "texts is the simple form: a list of plain texts combined with matchAll; use either query or texts. Results are paged: pass the returned NextCursor as before for older regorings. Only use it when the user explicitly asks you to read, summarise, analyse or quote the regorings; to just show them to the user, use build_regoring_search instead, which lets the client load them.")]
    public async Task<CommentSearchPage> SearchRegorings(
        [Description("Boolean text query object, see the tool description.")] CommentTextQueryNode? query = null,
        [Description("Simple form instead of query: plain texts to look for in the regoring body. Omit to search by author and/or forum only.")] string[]? texts = null,
        [Description("When several texts are given: true (default) requires all of them, false any of them.")] bool matchAll = true,
        [Description("Only return regorings of these Disqus user IDs. Use search_users to find an ID from a name.")] string[]? userIds = null,
        [Description("Only return regorings of these Disqus forum IDs.")] string[]? forumIds = null,
        [Description("Maximum number of regorings per page (1-100, default 20).")] int limit = 20,
        [Description("NextCursor of the previous page. Omit for the first page.")] string? before = null,
        CancellationToken cancellationToken = default)
    {
        var (textQuery, userList, forumList) = CommentTools.ResolveCriteria(query, texts, matchAll, userIds, forumIds);

        ChronologyCursor? beforeCursor = null;
        if (!string.IsNullOrEmpty(before) && !ChronologyCursor.TryParse(before, out beforeCursor))
        {
            throw new ArgumentException("before is invalid; pass the NextCursor of the previous page.");
        }

        var take = Math.Clamp(limit, 1, 100);
        var regorings = await mongoDao.SearchRegoringsCursored(cancellationToken, CommentSearchTextContains.AND,
                userList.ToHashSet(StringComparer.Ordinal), forumList.ToHashSet(StringComparer.Ordinal),
                [], take, beforeCursor, batchSize: take, textQuery: textQuery)
            .TakeAsync(take, cancellationToken);
        var last = regorings.Count == take ? regorings[^1].CommentBody : null;
        var nextCursor = last?.DisqusId is null ? null : ChronologyCursor.From(last).Encode();
        return new CommentSearchPage(regorings.Select(CommentDto.From).ToList(), nextCursor);
    }
}
