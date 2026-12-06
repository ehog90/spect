using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class UserTools(UserWorkerApiClient userWorker)
{
    [McpServerTool(Name = "search_users", UseStructuredContent = true, Title = "Search users", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Search Disqus users by display name or username. Also matches the custom name and the other names (OtherNames), so a result's Disqus name may differ from the keyword: a result whose CustomName or an OtherNames entry matches the keyword is the user searched for. Returns matching users with their IDs, which the other tools need. Name a user as \"CustomName (DisqusName)\", else \"matching OtherNames entry (DisqusName)\", else DisqusName. Only cached users are found. In Hungarian: CustomName is \"SPECT-es név\", DisplayName is \"főelnevezés\", OtherNames are \"egyéb ismert nevek\", Label is \"gyűjtőcímke\"; use these terms when answering in Hungarian.")]
    public async Task<IReadOnlyList<UserDetails>> SearchUsers(
        [Description("Text to match against display name or username.")] string keyword,
        [Description("Maximum number of users to return (1-100, default 10).")] int limit = 10,
        CancellationToken cancellationToken = default)
    {
        var users = await userWorker.SearchAsync(keyword, Math.Clamp(limit, 1, 100), cancellationToken);
        return users.Select(UserDetails.From).ToList();
    }

    [McpServerTool(Name = "get_user_details", UseStructuredContent = true, Title = "Get user details", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the details of a Disqus user by user ID: status, Disqus block, label, custom name, other names and known names. Name the user as \"CustomName (DisqusName)\", else \"OtherNames entry (DisqusName)\", else DisqusName; DisqusName is the name the user chose on Disqus, not a former name. Fails when the user is not in the cache. In Hungarian: CustomName is \"SPECT-es név\", DisplayName is \"főelnevezés\", OtherNames are \"egyéb ismert nevek\", Label is \"gyűjtőcímke\"; use these terms when answering in Hungarian.")]
    public async Task<UserDetails> GetUserDetails(
        [Description("Disqus user ID, for example 278741749.")] string userId,
        CancellationToken cancellationToken = default)
    {
        var users = await userWorker.GetByIdsAsync([userId], cancellationToken);
        var user = users.FirstOrDefault() ?? throw new ArgumentException($"No cached user with ID {userId}.");
        return UserDetails.From(user);
    }

    [McpServerTool(Name = "get_user_last_names", UseStructuredContent = true, Title = "Get user names", ReadOnly = true, Idempotent = true,
         Destructive = false, OpenWorld = false),
     Description("Get the names a Disqus user is known by. In order of priority: the custom name (if set), the other names, then the names reported by Disqus (not former names). The first one must be used as the user's name. Fails when the user is not in the cache. In Hungarian: CustomName is \"SPECT-es név\", DisplayName is \"főelnevezés\", OtherNames are \"egyéb ismert nevek\", Label is \"gyűjtőcímke\"; use these terms when answering in Hungarian.")]
    public async Task<IReadOnlyList<LastKnownName>> GetUserLastNames(
        [Description("Disqus user ID, for example 278741749.")] string userId,
        CancellationToken cancellationToken = default)
    {
        var users = await userWorker.GetByIdsAsync([userId], cancellationToken);
        var user = users.FirstOrDefault() ?? throw new ArgumentException($"No cached user with ID {userId}.");
        return UserDetails.From(user).LastKnownNames;
    }

    [McpServerTool(Name = "get_user_block", UseStructuredContent = true, Title = "Get the Disqus block of a user", ReadOnly = true,
         Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Tell whether a Disqus user is blocked, and if so the block type (SMALL kisblokk, MEDIUM középblokk, LARGE nagyblokk, MEGA megablokk), when it started and when it ends (no end for MEGA). " +
                 "The dates come already formatted in the given language and time zone: use the formatted values in the answer, do not format them again. " +
                 "Always pass the language of the user's prompt as language (for example hu for a Hungarian prompt). Fails when the user is not in the cache. " +
                 "Answer in one short sentence, like these examples (Jinks is the user's name): not blocked: \"Nincs blokkolva Jinks\"; with an end: \"Jinks jelenleg kisblokkon van eddig: holnap 11:12\" (say ma or holnap instead of the date when the end is today or tomorrow, otherwise use the formatted date); MEGA: \"Jinks megablokkon van határozatlan ideig.\"")]
    public async Task<UserBlockInfo> GetUserBlock(
        [Description("Disqus user ID, for example 278741749.")] string userId,
        [Description("BCP 47 language tag of the prompt, for example hu, en or de. Defaults to hu.")] string? language = null,
        [Description("IANA time zone for the dates, for example Europe/Budapest. Defaults to Europe/Budapest.")] string? timeZone = null,
        [Description("Date format: a .NET standard format (f long date with short time, g general, D long date, ...) or a custom pattern. Default: f.")] string? format = null,
        CancellationToken cancellationToken = default)
    {
        var users = await userWorker.GetByIdsAsync([userId], cancellationToken);
        var user = users.FirstOrDefault() ?? throw new ArgumentException($"No cached user with ID {userId}.");
        var lang = string.IsNullOrWhiteSpace(language) ? "hu" : language;
        var block = user.DisqusBlocked;
        var zone = string.IsNullOrWhiteSpace(timeZone) ? "Europe/Budapest" : timeZone.Trim();
        if (block is null || string.IsNullOrWhiteSpace(block.Type))
        {
            return new UserBlockInfo(user.UserId, false, null, null, null, null, null, null, false, zone, lang);
        }

        var since = block.Since is { } s ? DateTools.Format(AsUtc(s), lang, format, zone) : null;
        var until = block.Until is { } u ? DateTools.Format(AsUtc(u), lang, format, zone) : null;
        var type = block.Type.Trim().ToUpperInvariant();
        return new UserBlockInfo(user.UserId, true, type, HungarianName(type), since?.Iso, since?.Formatted, until?.Iso,
            until?.Formatted, until is null, zone, since?.Language ?? until?.Language ?? lang);
    }

    // The worker sends UTC; a value without an offset is read as UTC too.
    private static DateTimeOffset AsUtc(DateTime value) =>
        new(value.Kind == DateTimeKind.Local ? value.ToUniversalTime() : DateTime.SpecifyKind(value, DateTimeKind.Utc));

    private static string? HungarianName(string type) => type switch
    {
        "SMALL" => "kisblokk",
        "MEDIUM" => "középblokk",
        "LARGE" => "nagyblokk",
        "MEGA" => "megablokk",
        _ => null
    };
}
