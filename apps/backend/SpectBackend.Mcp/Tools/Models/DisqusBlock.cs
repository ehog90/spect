using System.ComponentModel;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[Description("The Disqus block of a user.")]
public sealed record DisqusBlock(
    [property: Description("Block type: SMALL, MEDIUM, LARGE or MEGA (MEGA never expires). In Hungarian: SMALL is kisblokk, MEDIUM is középblokk, LARGE is nagyblokk, MEGA is megablokk; use these names when answering in Hungarian.")]
    string? Type,
    [property: Description("When the block started, ISO 8601. Null when unknown.")]
    DateTime? Since,
    [property: Description("When the block expires, ISO 8601. Null for an indefinite (MEGA) block.")]
    DateTime? Until)
{
    public static DisqusBlock? From(WorkerUserBlock? block) =>
        block is null ? null : new DisqusBlock(block.Type, block.Since, block.Until);
}

[Description("The Disqus block of a user, with its dates formatted in the asked language and time zone.")]
public sealed record UserBlockInfo(
    [property: Description("Disqus user ID.")]
    string UserId,
    [property: Description("True when the user has an active Disqus block (Type is set); false when the user is not blocked.")]
    bool Blocked,
    [property: Description("Block type: SMALL, MEDIUM, LARGE or MEGA. Null when not blocked.")]
    string? Type,
    [property: Description("Hungarian name of the block type: kisblokk, középblokk, nagyblokk or megablokk. Null when not blocked.")]
    string? HungarianName,
    [property: Description("When the block started, ISO 8601 after time zone conversion. Null when not blocked or unknown.")]
    string? Since,
    [property: Description("The start of the block formatted in the asked language and time zone. Null when not blocked or unknown.")]
    string? SinceFormatted,
    [property: Description("When the block expires, ISO 8601 after time zone conversion. Null when not blocked or for an indefinite (MEGA) block.")]
    string? Until,
    [property: Description("The end of the block formatted in the asked language and time zone. Null when not blocked or for an indefinite (MEGA) block.")]
    string? UntilFormatted,
    [property: Description("True when the block has no end date (MEGA).")]
    bool Indefinite,
    [property: Description("The time zone the dates were converted to.")]
    string TimeZone,
    [property: Description("The language (culture) the dates were formatted with; empty for the invariant culture.")]
    string Language);
