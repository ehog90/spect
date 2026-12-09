namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>Asks the client to show the cadre sheet (káderlap) of a user, as on <c>/cadre-sheet/{userId}</c>.</summary>
public sealed record CadreSheetBlock(string UserId);
