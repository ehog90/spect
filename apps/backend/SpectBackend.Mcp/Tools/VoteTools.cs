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
                 "By default (process false) nothing is loaded: the client loads and shows the votes from these parameters, and you do not see them.")]
    public async Task<UserVotesCast> GetUserVotes(
        [Description("Disqus user ID of the voter. Use search_users to find it when only a name is known.")] string userId,
        [Description("all (default), up (only upvotes) or down (only downvotes).")] string vote = "all",
        [Description("Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.")] double? lastHours = null,
        [Description("Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.")] string? to = null,
        [Description("Maximum number of voted comments to list (0-200, default 50). The statistics always count every vote.")] int limit = DefaultCommentLimit,
        [Description("Leave false: the client loads and shows the statistics and the comments. " +
                     "Set true only when the user explicitly asks you to work with the votes: analyse, compare, explain or judge them, " +
                     "or answer a question about the numbers (\"hány\", \"kiket a legtöbbször\", \"elemezd\"). Showing or listing them is never a reason. " +
                     "When true, the statistics are returned to you.")]
        bool process = false,
        CancellationToken cancellationToken = default)
    {
        var (id, upvotes, start, end) = Validate(userId, vote, lastHours, from, to);
        // The SPECT chat does not call this without process: it hands the parameters to its client, which loads the
        // same result from GET /api/votes/user-votes.
        return await mongoDao.GetUserVotesCastAsync(id, start, end, upvotes,
            Math.Clamp(limit, 0, MaxCommentLimit), cancellationToken);
    }

    [McpServerTool(Name = "get_user_votes_received", UseStructuredContent = true, Title = "Get the votes a user received",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("How many upvotes and/or downvotes a user got, and from whom (Hungarian: ápvót = upvote, dánvót = downvote): the votes the user's own comments posted in a time window (at most 31 days) received, " +
                 "with statistics (totals, the voters who voted on the user most, the forums and threads with the most votes, a timeline) and the voted comments, newest first, as IDs with their vote counts. " +
                 "The window is applied to the post time of the user's comments, because votes carry no time of their own. " +
                 "Use either lastHours (for example 5, or 120 for 5 days) or from/to, not both. Defaults to the last 24 hours. " +
                 "By default (process false) nothing is loaded: the client loads and shows the votes from these parameters, and you do not see them.")]
    public async Task<UserVotesReceived> GetUserVotesReceived(
        [Description("Disqus user ID of the author whose comments received the votes. Use search_users to find it when only a name is known.")] string userId,
        [Description("all (default), up (only upvotes) or down (only downvotes).")] string vote = "all",
        [Description("Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.")] double? lastHours = null,
        [Description("Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.")] string? to = null,
        [Description("Maximum number of voted comments to list (0-200, default 50). The statistics always count every vote.")] int limit = DefaultCommentLimit,
        [Description("Leave false: the client loads and shows the statistics and the comments. " +
                     "Set true only when the user explicitly asks you to work with the votes: analyse, compare, explain or judge them, " +
                     "or answer a question about the numbers (\"hány\", \"kik a legtöbbször\", \"elemezd\"). Showing or listing them is never a reason. " +
                     "When true, the statistics are returned to you.")]
        bool process = false,
        CancellationToken cancellationToken = default)
    {
        var (id, upvotes, start, end) = Validate(userId, vote, lastHours, from, to);
        // Without process the SPECT chat hands the parameters to its client (GET /api/votes/user-votes-received).
        return await mongoDao.GetUserVotesReceivedAsync(id, start, end, upvotes,
            Math.Clamp(limit, 0, MaxCommentLimit), cancellationToken);
    }

    [McpServerTool(Name = "get_user_vote_balance", UseStructuredContent = true, Title = "Get a user's given and received votes",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("A user's vote balance in a time window (at most 31 days): the upvotes and/or downvotes the user gave and the ones the user's comments received, side by side " +
                 "(Hungarian: ápvót = upvote, dánvót = downvote), with the users the most votes were exchanged with (given to them and received from them) and a timeline of both directions. No comment list. " +
                 "The window is applied to the post time of the comments voted on, because votes carry no time of their own. " +
                 "Use either lastHours (for example 5, or 120 for 5 days) or from/to, not both. Defaults to the last 24 hours. " +
                 "By default (process false) nothing is loaded: the client loads and shows the balance from these parameters, and you do not see it.")]
    public async Task<UserVoteBalance> GetUserVoteBalance(
        [Description("Disqus user ID. Use search_users to find it when only a name is known.")] string userId,
        [Description("all (default), up (only upvotes) or down (only downvotes).")] string vote = "all",
        [Description("Look back this many hours from now (greater than 0, at most 744). Cannot be combined with from or to.")] double? lastHours = null,
        [Description("Window start (inclusive), ISO 8601, for example 2026-11-26T10:00:00Z. Values without an offset are read as UTC. Required when to is given.")] string? from = null,
        [Description("Window end (exclusive), ISO 8601. Defaults to now. The window from-to must not exceed 31 days.")] string? to = null,
        [Description("Leave false: the client loads and shows the balance. " +
                     "Set true only when the user explicitly asks you to work with the votes: analyse, compare, explain or judge them, " +
                     "or answer a question about the numbers (\"többet adott vagy kapott\", \"kivel szavaznak egymásra\", \"elemezd\"). Showing it is never a reason. " +
                     "When true, the statistics are returned to you.")]
        bool process = false,
        CancellationToken cancellationToken = default)
    {
        var (id, upvotes, start, end) = Validate(userId, vote, lastHours, from, to);
        // Without process the SPECT chat hands the parameters to its client (GET /api/votes/user-vote-balance).
        return await mongoDao.GetUserVoteBalanceAsync(id, start, end, upvotes, cancellationToken);
    }

    private static (string UserId, bool? Upvotes, DateTimeOffset From, DateTimeOffset To) Validate(string userId,
        string vote, double? lastHours, string? from, string? to)
    {
        var id = userId?.Trim() ?? string.Empty;
        if (id.Length == 0)
        {
            throw new ArgumentException("userId is required: use the Disqus user ID (search_users finds it from a name).");
        }

        if (!MongoDaoExtensions.TryParseVoteFilter(vote, out var upvotes))
        {
            throw new ArgumentException("vote must be all, up or down.");
        }

        var (start, end) = TimeRange.Resolve(lastHours, from, to);
        return (id, upvotes, start, end);
    }
}
