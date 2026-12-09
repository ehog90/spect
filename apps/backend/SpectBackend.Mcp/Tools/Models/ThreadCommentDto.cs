using System.ComponentModel;

namespace SpectBackend.Mcp.Tools;

[Description("A comment inside a thread's reply tree, flattened depth-first.")]
public sealed record ThreadCommentDto(
    [property: Description("Disqus comment ID. Use it with the comment tools (parents, replies, thread context).")]
    string? DisqusId,
    [property: Description("Disqus comment ID of the comment this one replies to. Null for a top-level comment.")]
    string? ParentDisqusId,
    [property: Description("Reply depth: 0 for a top-level comment, 1 for a reply to it, and so on.")]
    int Depth,
    [property: Description("When the comment was posted, ISO 8601.")]
    DateTime Time,
    [property: Description("Disqus user ID of the author. Use get_user_details for the user's custom name, which takes priority over the Disqus display name.")]
    string? AuthorUserId,
    [property: Description("Disqus display name the author had when posting. A custom name of the user (see get_user_details) takes priority over it; it is not a former name.")]
    string? AuthorDisplayName,
    [property: Description("Disqus username (handle) of the author.")]
    string? AuthorUserName,
    [property: Description("Raw comment text as written by the user.")]
    string? Message,
    [property: Description("Number of saved images attached to the comment. When above zero, get_comment_images returns their thumbnails.")]
    int ImageCount);
