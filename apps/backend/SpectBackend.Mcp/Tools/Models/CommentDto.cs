using System.ComponentModel;
using SpectBackend.Mcp.Clients;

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
    [property: Description("Raw comment text as written by the user.")]
    string? Message)
{
    public static CommentDto From(ApiComment comment) => new(comment.CommentBody?.DisqusId,
        comment.CommentBody?.Time ?? default, comment.ForumId, comment.ThreadBody?.ThreadId,
        comment.ThreadBody?.Name, comment.ThreadBody?.Link, comment.CommentBody?.Message?.Raw);
}
