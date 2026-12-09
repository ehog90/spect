namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client which Disqus block type to apply when the user asked to block a user without saying the type.
/// The client shows the options and sends the choice as the next message of the same conversation, so Claude calls
/// <c>set_disqus_block</c>. The chat blocks nothing for this block.
/// </summary>
/// <param name="UserId">The Disqus user ID to block.</param>
/// <param name="Options">The types to choose from: <c>SMALL</c> (1 day), <c>MEDIUM</c> (1 week), <c>LARGE</c> (1 month), <c>MEGA</c> (indefinite).</param>
public sealed record DisqusBlockChoiceBlock(string UserId, IReadOnlyList<string> Options)
{
    public static readonly IReadOnlyList<string> AllOptions = ["SMALL", "MEDIUM", "LARGE", "MEGA"];
}
