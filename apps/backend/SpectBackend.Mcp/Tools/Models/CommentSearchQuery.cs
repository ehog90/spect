using System.ComponentModel;
using SpectBackend.Entities.RestRequests;

namespace SpectBackend.Mcp.Tools;

[Description("A comment search for the client to run. It holds the query, and the matching comments only when process was requested.")]
public sealed record CommentSearchQuery(
    [property: Description("The normalised text query object (contains / not / and / or). Null when listing by author and/or forum only.")]
    CommentTextQueryNode? Query,
    [property: Description("Only comments of these Disqus user IDs. Empty for any author.")]
    IReadOnlyList<string> UserIds,
    [property: Description("Only comments of these Disqus forum IDs. Empty for all forums.")]
    IReadOnlyList<string> ForumIds,
    [property: Description("Number of comments the client shows per page, newest first.")]
    int Limit,
    [property: Description("The matching comments, newest first, only when process was true. Null otherwise: the client loads and shows them, and you do not see them.")]
    IReadOnlyList<CommentDto>? Comments);
