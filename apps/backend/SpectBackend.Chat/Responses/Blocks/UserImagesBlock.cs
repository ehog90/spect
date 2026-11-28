namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to load and show a user's last pictures with <c>GET /api/media/by-user/{userId}</c>. The chat does
/// not load them.
/// </summary>
/// <param name="UserId">Disqus user ID.</param>
/// <param name="Limit">Number of pictures (the <c>limit</c> query parameter), 1-200.</param>
/// <param name="ImageKind"><c>ALL</c>, <c>STATIC</c> or <c>ANIMATED</c> (the <c>imageKind</c> query parameter).</param>
/// <param name="ForumId">Disqus forum ID to filter by (the <c>forumId</c> query parameter); null for all forums.</param>
public sealed record UserImagesBlock(string UserId, int Limit, string ImageKind, string? ForumId);
