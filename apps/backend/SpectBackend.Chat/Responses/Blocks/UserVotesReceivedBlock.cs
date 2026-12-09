namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to load and show how many upvotes and/or downvotes a user's comments got in a window and from
/// whom, with
/// <c>GET /api/votes/user-votes-received?userId={UserId}&amp;vote={Vote}&amp;from={From}&amp;to={To}&amp;limit={Limit}</c>
/// (statistics, the voters and the voted comments). The chat does not load it; built from the
/// <c>get_user_votes_received</c> arguments.
/// </summary>
/// <param name="UserId">Disqus user ID of the author whose comments received the votes.</param>
/// <param name="Vote"><c>all</c>, <c>up</c> or <c>down</c>.</param>
/// <param name="From">Window start (inclusive), fixed when the answer was written; applied to the comments' post time.</param>
/// <param name="To">Window end (exclusive).</param>
/// <param name="LastHours">The hours the user asked for ("az elmúlt 5 órában"), for the label; null when from/to were given.</param>
/// <param name="Limit">How many voted comments to list (0-200).</param>
public sealed record UserVotesReceivedBlock(
    string UserId,
    string Vote,
    DateTimeOffset From,
    DateTimeOffset To,
    double? LastHours,
    int Limit);
