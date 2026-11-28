namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to show a sliding-window word cloud: the cloud of the last <paramref name="Days"/> days that the
/// user can slide back in time, loaded with <c>GET /api/comments/by-user/{userId}/word-cloud/sliding</c> (the
/// response holds the latest cloud and one diff per day of sliding back). The chat does not compute it.
/// </summary>
/// <param name="UserId">Disqus user ID.</param>
/// <param name="Days">Window length in days (1-365); null when the user named none, so the client's default (5) applies.</param>
/// <param name="MaxOffsetDays">How far back the window may slide (the <c>maxOffsetDays</c> query parameter); null for the most the API allows.</param>
/// <param name="HungarianStem">Merge inflected Hungarian word forms.</param>
public sealed record SlidingWordCloudBlock(string UserId, int? Days, int? MaxOffsetDays, bool HungarianStem);
