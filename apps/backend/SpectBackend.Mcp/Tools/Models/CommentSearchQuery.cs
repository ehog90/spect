using System.ComponentModel;

namespace SpectBackend.Mcp.Tools;

[Description("A comment search for the client to run. It holds only the query; no comments are loaded.")]
public sealed record CommentSearchQuery(
    [property: Description("How the texts are combined: AND (a comment must contain all of them) or OR (any of them).")]
    string Contains,
    [property: Description("Keywords to look for in the comment text, as plain text. Empty when searching by author or forum only.")]
    IReadOnlyList<string> Texts,
    [property: Description("Only comments of these Disqus user IDs. Empty for any author.")]
    IReadOnlyList<string> UserIds,
    [property: Description("Only comments of these Disqus forum IDs. Empty for all forums.")]
    IReadOnlyList<string> ForumIds,
    [property: Description("Number of comments the client shows per page, newest first.")]
    int Limit);
