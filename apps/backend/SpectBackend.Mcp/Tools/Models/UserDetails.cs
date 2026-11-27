using System.ComponentModel;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[Description("Details of a Disqus user from the user cache. If CustomName is set, it is the name to use for the user; the Disqus display name is not a former name, just the name Disqus reports, and must not be preferred over CustomName.")]
public sealed record UserDetails(
    [property: Description("Disqus user ID.")]
    string UserId,
    [property: Description("Name to use for the user. When a custom name is set, this is the custom name (it always takes priority over the Disqus display name); otherwise the most recent Disqus display name. Null when unknown.")]
    string? DisplayName,
    [property: Description("Account status as recorded in the user cache. Null when unknown.")]
    string? Status,
    [property: Description("True when the user is blocked.")]
    bool Blocked,
    [property: Description("True when the user is marked as a flagbot. False when not marked or when unknown.")]
    bool Flagbot,
    [property: Description("Free-form label assigned to the user. Null when none is set.")]
    string? Label,
    [property: Description("Custom name assigned to the user. When set, it takes priority and must be used as the user's name instead of the Disqus display name; the Disqus display name is not a former name of the user. Null when none is set.")]
    string? CustomName,
    [property: Description("When the user joined Disqus, ISO 8601. Null when unknown.")]
    DateTime? JoinDate,
    [property: Description("When the user was last seen commenting, ISO 8601. Null when unknown.")]
    DateTime? LastSeen,
    [property: Description("Names the user is known by. The custom name (if set) comes first and is the name to use, followed by the names reported by Disqus. Disqus names are not former names of the user.")]
    IReadOnlyList<LastKnownName> LastKnownNames)
{
    // The custom name takes priority over names Disqus reported.
    public static UserDetails From(WorkerUser user)
    {
        var knownNames = user.LastKnownNames.Select(n => new LastKnownName(n.DisplayName, n.UserName)).ToList();
        var customName = string.IsNullOrWhiteSpace(user.CustomName) ? null : user.CustomName;
        var displayName = customName ?? knownNames.FirstOrDefault()?.DisplayName;
        return new UserDetails(user.UserId, displayName, user.Status, user.Blocked, user.Flagbot ?? false,
            user.Label, customName, user.JoinDate, user.LastSeen, OrderNames(customName, knownNames));
    }

    public static IReadOnlyList<LastKnownName> OrderNames(string? customName, IReadOnlyList<LastKnownName> knownNames)
    {
        if (string.IsNullOrWhiteSpace(customName))
        {
            return knownNames;
        }

        var names = new List<LastKnownName> { new(customName, null) };
        names.AddRange(knownNames.Where(n => !string.Equals(n.DisplayName, customName, StringComparison.Ordinal)));
        return names;
    }
}
