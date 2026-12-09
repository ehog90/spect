using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// The answer to the <c>/user</c> command (the MCP prompt <c>user</c> with a <c>spect://users/{userId}</c> resource):
/// the picked user, hydrated from <c>GET /api/users/{userId}</c>, and the actions the client offers for them. The
/// client sends the chosen action's <see cref="UserAction.Message"/> as the next message of the same conversation;
/// Claude then does it like a typed request. The chat does nothing else for this block, and Claude is not called.
/// </summary>
/// <param name="UserId">Disqus user ID.</param>
/// <param name="Name">The user's name as the chat writes it: <c>customName (disqusName)</c>, else the first other name with the Disqus name, else the Disqus name.</param>
/// <param name="User">The user, the same object <c>GET /api/users/{userId}</c> returns; null when the API does not know them.</param>
/// <param name="Actions">The actions, grouped (<see cref="UserAction.Group"/>) and in display order.</param>
public sealed record UserActionsBlock(string UserId, string Name, User? User, IReadOnlyList<UserAction> Actions)
{
    /// <summary>
    /// The actions for a user. <paramref name="disqusBlocked"/> adds lifting the Disqus block. The messages name the
    /// user by ID, so Claude needs no search to do them.
    /// </summary>
    public static IReadOnlyList<UserAction> For(string userId, string name, bool disqusBlocked)
    {
        var who = $"a(z) „{name}” ({userId}) felhasználó";
        var actions = new List<UserAction>
        {
            new("cadreSheet", "profile", "Káderlap", $"Nyisd meg {who} káderlapját."),
            new("images", "profile", "Képek", $"Mutasd {who} képeit."),
            new("heatmap", "profile", "Hőtérkép", $"Mutasd {who} hőtérképét."),
            new("wordCloud1", "profile", "Szófelhő (1 nap)", $"Mutasd {who} 1 napos szófelhőjét."),
            new("wordCloud7", "profile", "Szófelhő (7 nap)", $"Mutasd {who} 7 napos szófelhőjét."),
            new("slidingWordCloud", "profile", "Csúszóablakos szófelhő", $"Mutasd {who} csúszóablakos szófelhőjét."),
            new("lastComments", "comments", "Utolsó kommentek", $"Mutasd {who} utolsó kommentjeit."),
            new("lastRegorings", "comments", "Utolsó regorozások", $"Mutasd {who} utolsó regorozásait."),
            new("votesCast", "votes", "Leadott szavazatok (24 óra)", $"Mit upvote-olt és downvote-olt {who} az elmúlt 24 órában?"),
            new("votesReceived", "votes", "Kapott szavazatok (24 óra)", $"Hány upvote-ot és downvote-ot kapott {who} az elmúlt 24 órában, és kitől?"),
            new("voteBalance", "votes", "Szavazatmérleg (24 óra)", $"Mutasd {who} adott és kapott szavazatait az elmúlt 24 órában egymás mellett."),
            new("disqusBlock", "moderation", "Disqus blokk", $"Blokkold Disquson {who}t."),
        };
        if (disqusBlocked)
        {
            actions.Add(new("liftDisqusBlock", "moderation", "Disqus blokk feloldása", $"Oldd fel {who} Disqus blokkját."));
        }

        return actions;
    }
}

/// <summary>One action of a <see cref="UserActionsBlock"/>.</summary>
/// <param name="Id">Stable ID, for icons and tests: <c>cadreSheet</c>, <c>images</c>, <c>heatmap</c>, <c>wordCloud1</c>, <c>wordCloud7</c>, <c>slidingWordCloud</c>, <c>lastComments</c>, <c>lastRegorings</c>, <c>votesCast</c>, <c>votesReceived</c>, <c>voteBalance</c>, <c>disqusBlock</c>, <c>liftDisqusBlock</c>.</param>
/// <param name="Group"><c>profile</c>, <c>comments</c>, <c>votes</c> or <c>moderation</c>.</param>
/// <param name="Label">Button label (Hungarian).</param>
/// <param name="Message">The message to send as the next turn when the action is chosen.</param>
public sealed record UserAction(string Id, string Group, string Label, string Message);
