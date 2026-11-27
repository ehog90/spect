using System.ComponentModel;

namespace SpectBackend.Mcp.Tools;

[Description("One page of comment search results, newest first.")]
public sealed record CommentSearchPage(
    [property: Description("Matching comments, newest first.")]
    IReadOnlyList<CommentDto> Comments,
    [property: Description("Pass as before to get the next (older) page. Null when the page was not full, so there are no more results.")]
    string? NextCursor);
