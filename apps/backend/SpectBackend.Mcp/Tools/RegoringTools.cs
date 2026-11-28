using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class RegoringTools(IMongoDao mongoDao)
{
    private const string RegoringDefinition =
        "Regorings are comments that mention the watched regor keywords; Spect saves them separately from the other comments.";

    [McpServerTool(Name = "get_last_regorings", UseStructuredContent = true, Title = "Get last regorings",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description(RegoringDefinition + " Get the most recent regorings of all users, newest first, optionally limited to one forum. Use offset to page through older ones.")]
    public async Task<IReadOnlyList<CommentDto>> GetLastRegorings(
        [Description("Look back this many days (1-365, default 14).")] int days = 14,
        [Description("Only return regorings of this forum (Disqus forum ID). Omit for all forums.")] string? forumId = null,
        [Description("Maximum number of comments (1-200, default 50).")] int limit = 50,
        [Description("Number of newest comments to skip, for paging (default 0).")] int offset = 0,
        CancellationToken cancellationToken = default)
    {
        var comments = await mongoDao.GetLatestRegoringsAsync(cancellationToken,
            TimeSpan.FromDays(Math.Clamp(days, 1, 365)), string.IsNullOrWhiteSpace(forumId) ? null : forumId,
            Math.Clamp(limit, 1, 200), Math.Max(offset, 0));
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
}
