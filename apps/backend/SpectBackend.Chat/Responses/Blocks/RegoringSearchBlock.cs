using System.Text.Json;
using SpectBackend.Entities.RestRequests;

namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to run a regoring search and show the regorings, with the parameters of
/// <c>GET /api/comments/search-regorings-sse</c>, which are those of <c>search-v2-sse</c>
/// (see <see cref="CommentSearchBlock"/>). Also used for "last regorings" of a user or a forum. The chat does not
/// load the regorings.
/// </summary>
/// <param name="Query">The normalised text query object (the <c>query</c> parameter, as JSON); null for no text condition.</param>
/// <param name="UserIds">Disqus user IDs of the authors (the <c>userIds</c> query parameter); empty for any author.</param>
/// <param name="ForumIds">Disqus forum IDs (the <c>forumIds</c> query parameter); empty for all forums.</param>
/// <param name="Limit">Regorings per page (the <c>limit</c> query parameter), 1-100.</param>
public sealed record RegoringSearchBlock(
    CommentTextQueryNode? Query,
    IReadOnlyList<string> UserIds,
    IReadOnlyList<string> ForumIds,
    int Limit)
{
    /// <summary>True when both blocks ask for the same search.</summary>
    public bool SameQuery(RegoringSearchBlock other) =>
        Limit == other.Limit && UserIds.SequenceEqual(other.UserIds) && ForumIds.SequenceEqual(other.ForumIds) &&
        JsonSerializer.Serialize(Query) == JsonSerializer.Serialize(other.Query);
}
