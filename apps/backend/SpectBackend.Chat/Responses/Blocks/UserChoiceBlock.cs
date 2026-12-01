using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client which user the question is about, when a name matched several users and none of them is clearly
/// the one meant. Unlike the parameter-only blocks it is hydrated: the chat loads each candidate from
/// <c>GET /api/users/{userId}</c>, so the client can show them without further requests. The client sends the chosen
/// <see cref="UserChoiceOption.Reply"/> (<c>displayName / username</c>) as the next message of the same conversation,
/// and Claude carries on with the original question for that user. Nothing else is done for this block.
/// </summary>
/// <param name="Query">The name the user wrote, in its dictionary form ("Jinks"), for the question label.</param>
/// <param name="Options">The candidates, in the order Claude gave them (most likely first), at least one.</param>
public sealed record UserChoiceBlock(string Query, IReadOnlyList<UserChoiceOption> Options)
{
    public const int MaxOptions = 10;
}

/// <summary>One candidate of a <see cref="UserChoiceBlock"/>.</summary>
/// <param name="UserId">Disqus user ID.</param>
/// <param name="DisplayName">The most recent Disqus display name; null when unknown.</param>
/// <param name="Username">The Disqus username (unique on Disqus); null when unknown.</param>
/// <param name="Reply">The message to send when this candidate is chosen: <c>displayName / username</c>.</param>
/// <param name="User">The user, the same object <c>GET /api/users/{userId}</c> returns (custom name, other names, label, ...).</param>
public sealed record UserChoiceOption(string UserId, string? DisplayName, string? Username, string Reply, User User)
{
    /// <summary>
    /// The reply message of a candidate: <c>displayName / username</c>. A missing part falls back to the other one,
    /// and to the user ID when both are missing, so the message always identifies one user.
    /// </summary>
    public static string BuildReply(string userId, string? displayName, string? username)
    {
        var display = string.IsNullOrWhiteSpace(displayName) ? null : displayName.Trim();
        var user = string.IsNullOrWhiteSpace(username) ? null : username.Trim();
        return $"{display ?? user ?? userId} / {user ?? userId}";
    }
}
