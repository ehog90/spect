using System.Text.Json;

namespace SpectBackend.Chat.Conversations;

/// <summary>A conversation in the list of <c>GET /api/chat/conversations</c>.</summary>
/// <param name="TurnCount">Questions asked so far.</param>
public sealed record ConversationSummaryDto(
    string Id,
    string? Summary,
    DateTimeOffset CreatedAt,
    DateTimeOffset LastUsedAt,
    int TurnCount,
    string? Model)
{
    public static ConversationSummaryDto From(ConversationDocument document) => new(document.Id, document.Summary,
        AsUtc(document.CreatedAt), AsUtc(document.LastUsedAt), document.TurnCount, document.Model);

    // Mongo returns UTC dates as DateTimeKind.Utc; be explicit so the offset is never taken from the server's zone.
    internal static DateTimeOffset AsUtc(DateTime value) =>
        new(DateTime.SpecifyKind(value, DateTimeKind.Utc), TimeSpan.Zero);
}

/// <summary>Body of <c>GET /api/chat/conversations/{id}</c>: the conversation and its turns in order.</summary>
public sealed record ConversationDto(ConversationSummaryDto Conversation, IReadOnlyList<ConversationTurnDto> Turns);

/// <summary>One question and the <see cref="Responses.ChatResponse"/> it got, as the client received it then.</summary>
public sealed record ConversationTurnDto(int Index, DateTimeOffset CreatedAt, string Message, JsonElement Response)
{
    public static ConversationTurnDto From(ConversationTurnDocument turn)
    {
        using var response = JsonDocument.Parse(turn.ResponseJson);
        return new ConversationTurnDto(turn.Index, ConversationSummaryDto.AsUtc(turn.CreatedAt), turn.Message,
            response.RootElement.Clone());
    }
}
