namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to load and show the votes a user gave and received in a window, side by side, with
/// <c>GET /api/votes/user-vote-balance?userId={UserId}&amp;vote={Vote}&amp;from={From}&amp;to={To}</c> (totals of
/// both directions, the users the most votes were exchanged with, a timeline). The chat does not load it; built from
/// the <c>get_user_vote_balance</c> arguments.
/// </summary>
/// <param name="UserId">Disqus user ID.</param>
/// <param name="Vote"><c>all</c>, <c>up</c> or <c>down</c>.</param>
/// <param name="From">Window start (inclusive), fixed when the answer was written; applied to the comments' post time.</param>
/// <param name="To">Window end (exclusive).</param>
/// <param name="LastHours">The hours the user asked for ("az elmúlt 3 napban" → 72), for the label; null when from/to were given.</param>
public sealed record UserVoteBalanceBlock(
    string UserId,
    string Vote,
    DateTimeOffset From,
    DateTimeOffset To,
    double? LastHours);
