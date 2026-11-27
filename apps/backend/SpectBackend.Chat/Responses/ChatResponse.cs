using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Responses;

/// <summary>Body of <c>POST /api/chat</c>.</summary>
/// <param name="ConversationId">ID returned by an earlier answer to continue that conversation. Omit to start a new one.</param>
/// <param name="Message">The user's message.</param>
public sealed record ChatRequest(string? ConversationId, string Message);

/// <summary>
/// The standard answer of the chat: Claude's text plus the users, comments and threads it refers to, in the same
/// shapes the Spect API returns them (<see cref="User"/> from <c>/api/users/{id}</c>, <see cref="Comment"/> from
/// <c>/api/comments/{id}</c>, <see cref="SavedThread"/> as in <c>/api/threads</c>), so clients can render them with
/// their existing components, and blocks with the parameters of what the client loads itself (pictures, cadre
/// sheets, word clouds, heatmaps).
/// </summary>
public sealed record ChatResponse(
    string ConversationId,
    string Text,
    IReadOnlyList<User> Users,
    IReadOnlyList<Comment> Comments,
    IReadOnlyList<SavedThread> Threads,
    IReadOnlyList<UserImagesBlock> UserImages,
    IReadOnlyList<CadreSheetBlock> CadreSheets,
    IReadOnlyList<WordCloudBlock> WordClouds,
    IReadOnlyList<SlidingWordCloudBlock> SlidingWordClouds,
    IReadOnlyList<HeatmapBlock> Heatmaps,
    string? StopReason);

/// <summary>
/// Asks the client to load and show a user's last pictures with <c>GET /api/media/by-user/{userId}</c>. The chat does
/// not load them.
/// </summary>
/// <param name="UserId">Disqus user ID.</param>
/// <param name="Limit">Number of pictures (the <c>limit</c> query parameter), 1-200.</param>
/// <param name="ImageKind"><c>ALL</c>, <c>STATIC</c> or <c>ANIMATED</c> (the <c>imageKind</c> query parameter).</param>
/// <param name="ForumId">Disqus forum ID to filter by (the <c>forumId</c> query parameter); null for all forums.</param>
public sealed record UserImagesBlock(string UserId, int Limit, string ImageKind, string? ForumId);

/// <summary>Asks the client to show the cadre sheet (káderlap) of a user, as on <c>/cadre-sheet/{userId}</c>.</summary>
public sealed record CadreSheetBlock(string UserId);

/// <summary>
/// Asks the client to build and show a user's word cloud (szófelhő), with the parameters of
/// <c>GET /api/comments/by-user/{userId}/word-cloud</c>. The chat does not compute it.
/// </summary>
/// <param name="UserId">Disqus user ID.</param>
/// <param name="Days">Look-back window in days (1-365); null when the user named no period, so the client's default applies.</param>
/// <param name="HungarianStem">Merge inflected Hungarian word forms.</param>
public sealed record WordCloudBlock(string UserId, int? Days, bool HungarianStem);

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

/// <summary>
/// Asks the client to load and show an activity heatmap (hour-of-week activity), with
/// <c>GET /api/heatmap/user/{userId}</c> or, for every user with a label, <c>GET /api/heatmap/label/{label}</c>.
/// Exactly one of the two is set. The chat does not load it.
/// </summary>
/// <param name="UserId">Disqus user ID, for a user's heatmap.</param>
/// <param name="Label">User label, for the merged heatmap of all users with that label.</param>
public sealed record HeatmapBlock(string? UserId, string? Label);

/// <summary>Payloads of the server-sent events of a streamed answer.</summary>
public static class ChatEvents
{
    /// <summary>Event names, in the order a client sees them: <c>conversation</c> first, <c>done</c> or <c>error</c> last.</summary>
    public const string Conversation = "conversation";
    public const string Text = "text";
    public const string ToolCall = "tool";
    public const string Done = "done";
    public const string Error = "error";

    public sealed record ConversationEvent(string ConversationId);

    public sealed record TextEvent(string Delta);

    /// <summary>A tool call Claude made. <c>Status</c> is <c>started</c>, <c>succeeded</c> or <c>failed</c>.</summary>
    public sealed record ToolCallEvent(string Id, string Name, string Status);

    public sealed record ErrorEvent(string Message);
}
