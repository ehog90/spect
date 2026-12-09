using System.ComponentModel;

namespace SpectBackend.Mcp.Tools;

[Description("Number of comments a user posted in a time window.")]
public sealed record CommentCount(
    [property: Description("Disqus user ID the comments were counted for.")]
    string UserId,
    [property: Description("Start of the counted window (inclusive), ISO 8601 with offset.")]
    DateTimeOffset From,
    [property: Description("End of the counted window (exclusive), ISO 8601 with offset.")]
    DateTimeOffset To,
    [property: Description("Number of comments the user posted within the window.")]
    long Count);
