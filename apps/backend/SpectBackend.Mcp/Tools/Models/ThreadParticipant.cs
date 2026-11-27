using System.ComponentModel;

namespace SpectBackend.Mcp.Tools;

[Description("Number of comments one user posted in a thread.")]
public sealed record ThreadParticipant(
    [property: Description("Disqus user ID.")]
    string UserId,
    [property: Description("Number of comments the user posted in the thread.")]
    int CommentCount);
