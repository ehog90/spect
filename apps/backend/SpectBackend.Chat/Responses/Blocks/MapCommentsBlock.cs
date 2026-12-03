namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// The comments that name the places of the map. The answer does not carry them: the client loads them itself with
/// <c>POST /api/comments/by-ids</c> from these IDs, so the chat returns no comment text for a map.
/// </summary>
/// <param name="CommentIds">Disqus comment IDs (DisqusId) of the markers' comments, in marker order, each once (1-1000).</param>
public sealed record MapCommentsBlock(IReadOnlyList<string> CommentIds);
