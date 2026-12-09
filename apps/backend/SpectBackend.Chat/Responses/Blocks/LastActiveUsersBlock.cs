namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// The answer to the <c>/last_active_users</c> command: asks the client to load and show the most recently active
/// users with <c>GET /api/users/recent-user-activity?forumId={ForumId}&amp;limit={Count}</c>. The chat loads nothing,
/// and Claude is not called.
/// </summary>
/// <param name="ForumId">Only this forum (Disqus forum ID); null for all watched forums.</param>
/// <param name="Count">How many users to show per forum (1-200, 10 by default).</param>
public sealed record LastActiveUsersBlock(string? ForumId, int Count);
