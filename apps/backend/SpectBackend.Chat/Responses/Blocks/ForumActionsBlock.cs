using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// The answer to the <c>/forum</c> command (the MCP prompt <c>forum</c> with a <c>spect://forums/{forumId}</c>
/// resource): the picked forum, hydrated from <c>GET /api/watched-forums/{disqusId}</c>, and the actions the client
/// offers for it. The client sends the chosen action's <see cref="ForumAction.Message"/> (with its
/// <see cref="ForumAction.Command"/>, when set) as the next message of the same conversation. Claude is not called.
/// </summary>
/// <param name="ForumId">Disqus forum ID (short name), for example <c>preshaz-1</c>.</param>
/// <param name="Name">The forum's display name; the ID when it has none.</param>
/// <param name="Deactivated">True when the forum's ingestion is paused, so it gets no new comments.</param>
/// <param name="Forum">The forum, the same object <c>GET /api/watched-forums/{disqusId}</c> returns (with its colours and icon); null when the API does not know it.</param>
/// <param name="Actions">The actions, grouped (<see cref="ForumAction.Group"/>) and in display order.</param>
public sealed record ForumActionsBlock(string ForumId, string Name, bool Deactivated, WatchedForum? Forum,
    IReadOnlyList<ForumAction> Actions)
{
    /// <summary>The actions for a forum. The messages name the forum by ID, so Claude needs no search to do them.</summary>
    public static IReadOnlyList<ForumAction> For(string forumId, string name)
    {
        var which = $"a(z) „{name}” ({forumId}) fórum";
        return
        [
            new("activityGraph1", "activity", "Aktivitási gráf (1 nap)",
                $"Rajzold ki {which} aktivitási gráfját az elmúlt 1 napra.", null),
            new("activityGraph7", "activity", "Aktivitási gráf (7 nap)",
                $"Rajzold ki {which} aktivitási gráfját az elmúlt 7 napra.", null),
            new("lastActiveUsers", "activity", "Legutóbb aktív felhasználók",
                $"/last_active_users {forumId}",
                new ChatCommand("last_active_users", new Dictionary<string, string> { ["forumId"] = forumId })),
            new("lastComments", "comments", "Utolsó kommentek", $"Mutasd {which} utolsó kommentjeit.", null),
            new("lastRegorings", "comments", "Utolsó regorozások", $"Mutasd {which} utolsó regorozásait.", null),
            new("newestThreads", "threads", "Legújabb szálak", $"Mutasd {which} legújabb szálait.", null),
        ];
    }
}

/// <summary>One action of a <see cref="ForumActionsBlock"/>.</summary>
/// <param name="Id">Stable ID, for icons and tests: <c>activityGraph1</c>, <c>activityGraph7</c>, <c>lastActiveUsers</c>, <c>lastComments</c>, <c>lastRegorings</c>, <c>newestThreads</c>.</param>
/// <param name="Group"><c>activity</c>, <c>comments</c> or <c>threads</c>.</param>
/// <param name="Label">Button label (Hungarian).</param>
/// <param name="Message">The message to send as the next turn when the action is chosen.</param>
/// <param name="Command">When set, send it as the request's <c>command</c> with the <see cref="Message"/> (a slash command answered without Claude); null for a plain message.</param>
public sealed record ForumAction(string Id, string Group, string Label, string Message, ChatCommand? Command);
