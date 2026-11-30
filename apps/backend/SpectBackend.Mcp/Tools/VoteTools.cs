using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class VoteTools(IMongoDao mongoDao)
{
    public const int DefaultCommentLimit = 50;
    public const int MaxCommentLimit = 200;

    [McpServerTool(Name = "get_user_votes", UseStructuredContent = true, Title = "Get a user's votes",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("What a user upvoted and/or downvoted (Hungarian: ápvót = upvote, dánvót = downvote): the votes the user cast on comments posted in a time window (at most 31 days), " +
                 "with statistics (totals, the authors, forums and threads voted on most, a timeline) and the voted comments, newest first, as IDs only. " +
                 "The window is applied to the post time of the comments, because votes carry no time of their own. " +
                 "Use either lastHours (for example 5, or 120 for 5 days) or from/to, not both. Defaults to the last 24 hours. " +
                 "By default (process false) the client shows the result and you do not see it.")]
    public async Task<UserVotesCast> GetUserVotes(
        [Description("Disqus user ID of the voter. Use search_users to find it when only a name is known.")] string userId,
        [Description("all (default), up (only upvotes) or down (only downvotes).")] string vote = "all",
        [Description("Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.")] double? lastHours = null,
        [Description("Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.")] string? to = null,
        [Description("Maximum number of voted comments to list (0-200, default 50). The statistics always count every vote.")] int limit = DefaultCommentLimit,
        [Description("Leave false: the client shows the statistics and the comments, and you only get a confirmation. " +
                     "Set true only when the user explicitly asks you to work with the votes: analyse, compare, explain or judge them, " +
                     "or answer a question about the numbers (\"hány\", \"kiket a legtöbbször\", \"elemezd\"). Showing or listing them is never a reason. " +
                     "When true, the statistics are returned to you.")]
        bool process = false,
        CancellationToken cancellationToken = default)
    {
        var id = userId?.Trim() ?? string.Empty;
        if (id.Length == 0)
        {
            throw new ArgumentException("userId is required: use the Disqus user ID (search_users finds it from a name).");
        }

        var filter = (vote ?? "all").Trim().ToLowerInvariant();
        bool? upvotes = filter switch
        {
            "all" or "" => null,
            "up" => true,
            "down" => false,
            _ => throw new ArgumentException("vote must be all, up or down.")
        };

        var (start, end) = TimeRange.Resolve(lastHours, from, to);
        // Cursor + reduce: the database streams only the projected votes, and each batch is folded into the counters.
        var reducer = await mongoDao
            .GetVotesCastByUserCursorAsync(id, start.UtcDateTime, end.UtcDateTime, upvotes, cancellationToken)
            .ReduceAsync(new CastVoteReducer(start, end, Math.Clamp(limit, 0, MaxCommentLimit)),
                (accumulator, castVote) => accumulator.Add(castVote), cancellationToken);
        return reducer.Build(id, upvotes switch { true => "up", false => "down", null => "all" });
    }
}
