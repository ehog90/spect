using System.ComponentModel;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Mcp.Tools;

[Description("A Disqus comment together with the thread it was posted in.")]
public sealed record CommentDto(
    [property: Description("Disqus comment ID. Use it with the comment tools (parents, replies, thread context).")]
    string? DisqusId,
    [property: Description("When the comment was posted, ISO 8601.")]
    DateTime Time,
    [property: Description("ID of the Disqus forum (site) the comment belongs to.")]
    string? ForumId,
    [property: Description("Disqus thread ID. Use it with the thread tools (get_thread_stats, get_thread_comments).")]
    string? ThreadId,
    [property: Description("Title of the thread the comment was posted in.")]
    string? ThreadName,
    [property: Description("URL of the thread the comment was posted in.")]
    string? ThreadLink,
    [property: Description("Disqus user ID of the comment's author. Use get_user_details for the user's custom name, which takes priority over the Disqus display name.")]
    string? AuthorUserId,
    [property: Description("Disqus display name the author had when posting. A custom name of the user (see get_user_details) takes priority over it; it is not a former name.")]
    string? AuthorDisplayName,
    [property: Description("Disqus username (handle) of the author.")]
    string? AuthorUserName,
    [property: Description("Raw comment text as written by the user.")]
    string? Message,
    [property: Description("Number of saved images attached to the comment. When above zero, get_comment_images returns their thumbnails.")]
    int ImageCount)
{
    public static CommentDto From(Comment comment) => new(comment.CommentBody?.DisqusId,
        comment.CommentBody?.Time ?? default, comment.ForumId, comment.ThreadBody?.ThreadId,
        comment.ThreadBody?.Name, comment.ThreadBody?.Link, comment.CommentBody?.Author?.UserId,
        comment.CommentBody?.Author?.DisplayName, comment.CommentBody?.Author?.UserName,
        comment.CommentBody?.Message?.Raw, comment.Images?.Count() ?? 0);
}
