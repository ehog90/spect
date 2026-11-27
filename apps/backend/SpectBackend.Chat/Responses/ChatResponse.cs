using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Responses;

/// <summary>Body of <c>POST /api/chat</c>.</summary>
/// <param name="ConversationId">ID returned by an earlier answer to continue that conversation. Omit to start a new one.</param>
/// <param name="Message">The user's message.</param>
public sealed record ChatRequest(string? ConversationId, string Message);

/// <summary>
/// The standard answer of the chat: Claude's text plus the users, comments, threads and pictures it refers to, in
/// the same shapes the Spect API returns them (<see cref="User"/> from <c>/api/users/{id}</c>, <see cref="Comment"/>
/// from <c>/api/comments/{id}</c>, <see cref="SavedThread"/> as in <c>/api/threads</c>, <see cref="BasicMediaInfo"/>
/// as in <c>/api/media/by-user/{userId}</c>), so clients can render them with their existing components.
/// </summary>
public sealed record ChatResponse(
    string ConversationId,
    string Text,
    IReadOnlyList<User> Users,
    IReadOnlyList<Comment> Comments,
    IReadOnlyList<SavedThread> Threads,
    IReadOnlyList<BasicMediaInfo> Media,
    IReadOnlyList<CadreSheetBlock> CadreSheets,
    IReadOnlyList<WordCloudBlock> WordClouds,
    string? StopReason);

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
