using System.ComponentModel;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[Description("Details of a Disqus user from the user cache. Name the user like this: when CustomName is set, \"CustomName (DisqusName)\"; otherwise, when OtherNames is set, \"the OtherNames entry that matched the searched name, or the first one (DisqusName)\"; otherwise just DisqusName. DisqusName is the name the user chose on Disqus, not a former name. Leave out the brackets when they would repeat the name.")]
public sealed record UserDetails(
    [property: Description("Disqus user ID.")]
    string UserId,
    [property: Description("Main name of the user: the custom name when set, otherwise the first of the other names, otherwise the Disqus name. Null when unknown.")]
    string? DisplayName,
    [property: Description("The name the user chose on Disqus (the most recent Disqus display name). Shown in brackets after the custom name or the other name; the name to use when neither is set. Null when unknown.")]
    string? DisqusName,
    [property: Description("Account status as recorded in the user cache. Null when unknown.")]
    string? Status,
    [property: Description("True when the user is blocked.")]
    bool Blocked,
    [property: Description("True when the user is marked as a flagbot. False when not marked or when unknown.")]
    bool Flagbot,
    [property: Description("Free-form label assigned to the user. Null when none is set.")]
    string? Label,
    [property: Description("Custom name assigned to the user. When set, it is the user's name, followed by DisqusName in brackets. Null when none is set.")]
    string? CustomName,
    [property: Description("Other names the user goes by, most important first. Search also matches them. When no custom name is set, the entry that matched the searched name (or the first one) is the user's name, followed by DisqusName in brackets. Null when the user has none.")]
    IReadOnlyList<string>? OtherNames,
    [property: Description("When the user joined Disqus, ISO 8601. Null when unknown.")]
    DateTime? JoinDate,
    [property: Description("When the user was last seen commenting, ISO 8601. Null when unknown.")]
    DateTime? LastSeen,
    [property: Description("Names the user is known by, in order of priority: the custom name (if set), the other names, then the names reported by Disqus. The first one is the name to use. Disqus names are not former names of the user.")]
    IReadOnlyList<LastKnownName> LastKnownNames)
{
    // Name priority: the custom name, then the other names, then the names Disqus reported.
    public static UserDetails From(WorkerUser user)
    {
        var knownNames = user.LastKnownNames.Select(n => new LastKnownName(n.DisplayName, n.UserName)).ToList();
        var customName = string.IsNullOrWhiteSpace(user.CustomName) ? null : user.CustomName;
        var otherNames = (user.OtherNames ?? [])
            .Where(name => !string.IsNullOrWhiteSpace(name))
            .Select(name => name.Trim())
            .Distinct(StringComparer.Ordinal)
            .ToList();
        var ordered = OrderNames(customName, otherNames, knownNames);
        // The field may be missing for a user: then it stays null instead of becoming an empty array.
        var displayName = ordered.FirstOrDefault()?.DisplayName;
        var disqusName = knownNames.Select(n => n.DisplayName).FirstOrDefault(n => !string.IsNullOrWhiteSpace(n))
                         ?? knownNames.Select(n => n.UserName).FirstOrDefault(n => !string.IsNullOrWhiteSpace(n));
        return new UserDetails(user.UserId, displayName, disqusName, user.Status, user.Blocked, user.Flagbot ?? false,
            user.Label, customName, otherNames.Count > 0 ? otherNames : null, user.JoinDate, user.LastSeen, ordered);
    }

    /// <summary>The custom name, the other names, then the Disqus names, without repeating a display name.</summary>
    public static IReadOnlyList<LastKnownName> OrderNames(string? customName, IReadOnlyList<string> otherNames,
        IReadOnlyList<LastKnownName> knownNames)
    {
        var names = new List<LastKnownName>();
        if (!string.IsNullOrWhiteSpace(customName))
        {
            names.Add(new LastKnownName(customName, null));
        }

        foreach (var other in otherNames)
        {
            if (!names.Any(n => string.Equals(n.DisplayName, other, StringComparison.Ordinal)))
            {
                names.Add(new LastKnownName(other, null));
            }
        }

        names.AddRange(knownNames.Where(known =>
            !names.Any(n => n.UserName is null && string.Equals(n.DisplayName, known.DisplayName, StringComparison.Ordinal))));
        return names;
    }
}
