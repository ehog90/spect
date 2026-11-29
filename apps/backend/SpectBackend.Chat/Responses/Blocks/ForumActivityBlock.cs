namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to draw the activity graph of a forum: the votes and replies between its users over the last
/// whole days, from <c>GET /api/votes/forum-relations?forumId={ForumId}&amp;daysBack={Days}</c>
/// (see <c>votes-forum-relations.md</c>). The chat does not load it.
/// </summary>
/// <param name="ForumId">Disqus forum ID (short name), for example <c>preshaz-1</c>.</param>
/// <param name="Days">Whole days back from now, 1-7 (the <c>daysBack</c> parameter).</param>
public sealed record ForumActivityBlock(string ForumId, int Days);
