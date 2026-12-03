using SpectBackend.Chat.Responses.Blocks;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Responses;

/// <summary>Body of <c>POST /api/chat</c>.</summary>
/// <param name="ConversationId">ID returned by an earlier answer to continue that conversation. Omit to start a new one.</param>
/// <param name="Message">The user's message.</param>
/// <param name="Command">Set when the user ran a slash command (an MCP prompt of <c>GET /api/chat/prompts</c>), for example <c>/user @paulina</c>; <c>Message</c> is then the text as typed.</param>
/// <param name="EditTurnIndex">
/// Edits an earlier question: the index of the turn (<c>turns[].index</c>) whose message is replaced by
/// <paramref name="Message"/>. That turn and every turn after it are dropped and the turn is answered again.
/// Needs <paramref name="ConversationId"/>.
/// </param>
public sealed record ChatRequest(string? ConversationId, string Message, ChatCommand? Command = null,
    int? EditTurnIndex = null);

/// <summary>The edit asked for cannot be done (no conversation, or no such turn). The message is for the client.</summary>
public sealed class InvalidEditException(string message) : Exception(message);

/// <summary>A slash command: an MCP prompt and its arguments.</summary>
/// <param name="Prompt">Prompt name, for example <c>user</c>.</param>
/// <param name="Arguments">Prompt arguments by name, for example <c>{ "userId": "12345" }</c> (a <c>spect://users/{userId}</c> URI is also accepted there).</param>
public sealed record ChatCommand(string Prompt, IReadOnlyDictionary<string, string>? Arguments);

/// <summary>
/// The standard answer of the chat: Claude's text plus the users, comments and threads it refers to, in the same
/// shapes the Spect API returns them (<see cref="User"/> from <c>/api/users/{id}</c>, <see cref="Comment"/> from
/// <c>/api/comments/{id}</c>, <see cref="SavedThread"/> as in <c>/api/threads</c>), so clients can render them with
/// their existing components, and blocks with the parameters of what the client loads itself (pictures, cadre
/// sheets, word clouds, heatmaps, comment and regoring searches, forum activity graphs). <c>Summary</c> is the
/// short summary of the conversation's first prompt, as the conversation list shows it.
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
    IReadOnlyList<CommentSearchBlock> CommentSearches,
    IReadOnlyList<RegoringSearchBlock> RegoringSearches,
    IReadOnlyList<ForumActivityBlock> ForumActivities,
    IReadOnlyList<BackfillChoiceBlock> BackfillChoices,
    IReadOnlyList<DisqusBlockChoiceBlock> DisqusBlockChoices,
    IReadOnlyList<UserChoiceBlock> UserChoices,
    IReadOnlyList<UserActionsBlock> UserActions,
    IReadOnlyList<UserVotesBlock> UserVotes,
    IReadOnlyList<UserVotesReceivedBlock> UserVotesReceived,
    IReadOnlyList<UserVoteBalanceBlock> UserVoteBalances,
    IReadOnlyList<LastActiveUsersBlock> LastActiveUsers,
    IReadOnlyList<LastActiveThreadsBlock> LastActiveThreads,
    IReadOnlyList<ForumActionsBlock> ForumActions,
    IReadOnlyList<MapBlock> Maps,
    IReadOnlyList<MapCommentsBlock> MapComments,
    string? StopReason,
    string? Summary);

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
