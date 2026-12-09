namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to load and show an activity heatmap (hour-of-week activity), with
/// <c>GET /api/heatmap/user/{userId}</c> or, for every user with a label, <c>GET /api/heatmap/label/{label}</c>.
/// Exactly one of the two is set. The chat does not load it.
/// </summary>
/// <param name="UserId">Disqus user ID, for a user's heatmap.</param>
/// <param name="Label">User label, for the merged heatmap of all users with that label.</param>
public sealed record HeatmapBlock(string? UserId, string? Label);
