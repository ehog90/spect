using System.ComponentModel;

namespace SpectBackend.Mcp.Tools;

[Description("A user who recently commented in a forum.")]
public sealed record RecentActiveUser(
    [property: Description("Disqus user ID. Use get_user_details for the user's name; a custom name takes priority over the Disqus display name.")]
    string? UserId,
    [property: Description("When the user last commented in the forum, ISO 8601.")]
    DateTime LastCommentTime,
    [property: Description("Number of comments the user posted in the forum within the analysed recent comments.")]
    int CommentCount);
