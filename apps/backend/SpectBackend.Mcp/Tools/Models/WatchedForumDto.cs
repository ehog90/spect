using System.ComponentModel;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Mcp.Tools;

[Description("A Disqus forum (site) watched by Spect.")]
public sealed record WatchedForumDto(
    [property: Description("Disqus forum ID (short name). It is the ForumId of comments and threads from the other tools.")]
    string? DisqusId,
    [property: Description("Display name of the forum.")]
    string? Name,
    [property: Description("True when ingestion is paused for the forum, so no new comments are collected. False while it is actively ingested.")]
    bool Deactivated)
{
    public static WatchedForumDto From(WatchedForum forum) => new(forum.DisqusID, forum.Name, forum.Deactivated);
}
