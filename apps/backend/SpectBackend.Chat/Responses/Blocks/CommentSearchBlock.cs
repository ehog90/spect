using System.Text.Json;
using SpectBackend.Entities.RestRequests;

namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to run a comment search and show the comments, with the parameters of
/// <c>GET /api/comments/search-v2-sse</c>. Also used for "last comments" of a user or a forum: those are a search by
/// author or forum only. The chat does not load the comments.
/// </summary>
/// <param name="Query">
/// The normalised text query object (the <c>query</c> parameter, as JSON): <c>{ "contains": "…" }</c>,
/// <c>{ "not": … }</c>, <c>{ "and": [ … ] }</c> or <c>{ "or": [ … ] }</c>; null when searching by author or forum only.
/// </param>
/// <param name="UserIds">Disqus user IDs of the authors (the <c>userIds</c> query parameter); empty for any author.</param>
/// <param name="ForumIds">Disqus forum IDs (the <c>forumIds</c> query parameter); empty for all forums.</param>
/// <param name="Limit">Comments per page (the <c>limit</c> query parameter), 1-100.</param>
public sealed record CommentSearchBlock(
    CommentTextQueryNode? Query,
    IReadOnlyList<string> UserIds,
    IReadOnlyList<string> ForumIds,
    int Limit)
{
    /// <summary>True when both blocks ask for the same search.</summary>
    public bool SameQuery(CommentSearchBlock other) =>
        Limit == other.Limit && UserIds.SequenceEqual(other.UserIds) && ForumIds.SequenceEqual(other.ForumIds) &&
        JsonSerializer.Serialize(Query) == JsonSerializer.Serialize(other.Query);
}
