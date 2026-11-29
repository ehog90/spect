namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client which backfill to start when the user asked for a backfill without saying whether users or
/// comments. The client shows the choice (and asks for the hours when <see cref="Hours"/> is <c>null</c>), then
/// sends the answer as the next message of the same conversation, so Claude starts it with
/// <c>start_user_backfill</c> or <c>start_comment_backfill</c>. The chat starts nothing for this block.
/// </summary>
/// <param name="Hours">The hours the user named, 1-8760; <c>null</c> when none was named.</param>
/// <param name="Options">The kinds to choose from: <c>comments</c> and <c>users</c>.</param>
public sealed record BackfillChoiceBlock(int? Hours, IReadOnlyList<string> Options)
{
    public static readonly IReadOnlyList<string> AllOptions = ["comments", "users"];
}
