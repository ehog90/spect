namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to build and show a user's word cloud (szófelhő), with the parameters of
/// <c>GET /api/comments/by-user/{userId}/word-cloud</c>. The chat does not compute it.
/// </summary>
/// <param name="UserId">Disqus user ID.</param>
/// <param name="Days">Look-back window in days (1-365); null when the user named no period, so the client's default applies.</param>
/// <param name="HungarianStem">Merge inflected Hungarian word forms.</param>
public sealed record WordCloudBlock(string UserId, int? Days, bool HungarianStem);
