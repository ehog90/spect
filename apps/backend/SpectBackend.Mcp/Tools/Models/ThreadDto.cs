using System.ComponentModel;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Mcp.Tools;

[Description("A Disqus discussion thread.")]
public sealed record ThreadDto(
    [property: Description("Disqus thread ID. Use it with get_thread_stats and get_thread_comments.")]
    string? ThreadId,
    [property: Description("Thread title.")]
    string? Title,
    [property: Description("URL of the thread.")]
    string? Link,
    [property: Description("ID of the Disqus forum (site) the thread belongs to.")]
    string? ForumId,
    [property: Description("URL slug of the thread.")]
    string? Slug,
    [property: Description("When the thread was created, ISO 8601.")]
    DateTime Created,
    [property: Description("When the thread last received a comment, ISO 8601.")]
    DateTime LastPush,
    [property: Description("Total number of comments saved for the thread.")]
    int CommentCount)
{
    public static ThreadDto From(SavedThread thread) => new(thread.ThreadId,
        string.IsNullOrWhiteSpace(thread.CleanTitle) ? thread.Title : thread.CleanTitle, thread.Link,
        thread.ForumId, thread.Slug, thread.Created, thread.LastPush, thread.CommentCount);
}
