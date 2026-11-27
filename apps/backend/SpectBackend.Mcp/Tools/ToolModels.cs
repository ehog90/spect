using System.ComponentModel;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[Description("A name a Disqus user has been known by.")]
public sealed record LastKnownName(
    [property: Description("Display name shown on Disqus. For the custom name entry this is the custom name itself, which takes priority over the Disqus names.")]
    string? DisplayName,
    [property: Description("Disqus username (handle). Null for the custom name entry or when unknown.")]
    string? UserName);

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

[Description("Number of comments a user posted in a time window.")]
public sealed record CommentCount(
    [property: Description("Disqus user ID the comments were counted for.")]
    string UserId,
    [property: Description("Start of the counted window (inclusive), ISO 8601 with offset.")]
    DateTimeOffset From,
    [property: Description("End of the counted window (exclusive), ISO 8601 with offset.")]
    DateTimeOffset To,
    [property: Description("Number of comments the user posted within the window.")]
    long Count);

[Description("A Disqus comment together with the thread it was posted in.")]
public sealed record CommentDto(
    [property: Description("Disqus comment ID. Use it with the comment tools (parents, replies, thread context).")]
    string? DisqusId,
    [property: Description("When the comment was posted, ISO 8601.")]
    DateTime Time,
    [property: Description("ID of the Disqus forum (site) the comment belongs to.")]
    string? ForumId,
    [property: Description("Title of the thread the comment was posted in.")]
    string? ThreadName,
    [property: Description("URL of the thread the comment was posted in.")]
    string? ThreadLink,
    [property: Description("Raw comment text as written by the user.")]
    string? Message)
{
    public static CommentDto From(ApiComment comment) => new(comment.CommentBody?.DisqusId,
        comment.CommentBody?.Time ?? default, comment.ForumId, comment.ThreadBody?.Name, comment.ThreadBody?.Link,
        comment.CommentBody?.Message?.Raw);
}

[Description("How often a word occurs in a user's comments.")]
public sealed record WordCount(
    [property: Description("The word, stemmed when Hungarian stemming was requested.")]
    string Word,
    [property: Description("Number of occurrences of the word in the analysed comments.")]
    int Count);
