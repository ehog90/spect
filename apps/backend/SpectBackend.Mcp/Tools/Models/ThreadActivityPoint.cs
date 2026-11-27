using System.ComponentModel;

namespace SpectBackend.Mcp.Tools;

[Description("Comment and vote activity of a thread in one 10-minute window.")]
public sealed record ThreadActivityPoint(
    [property: Description("Start of the 10-minute window, ISO 8601 (UTC).")]
    DateTime Bucket,
    [property: Description("Number of comments posted in the window.")]
    int Comments,
    [property: Description("Number of votes cast in the window.")]
    int Votes);
