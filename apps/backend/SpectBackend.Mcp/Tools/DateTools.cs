using System.ComponentModel;
using System.Globalization;
using ModelContextProtocol.Server;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class DateTools
{
    // Same default as the ianaTimeZoneId parameters of SpectBackend.Api.
    private const string DefaultTimeZone = "Europe/Budapest";

    [McpServerTool(Name = "format_date", UseStructuredContent = true, Title = "Format an ISO date",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = false),
     Description("Convert an ISO 8601 date or date-time (as returned by the other tools) to a human-readable string in any format, localised to a language. " +
                 "Always pass the language of the user's prompt as language (for example hu for a Hungarian prompt), so month and day names come out in the language the user writes in.")]
    public FormattedDate FormatDate(
        [Description("ISO 8601 date or date-time, for example 2026-11-26T10:00:00Z. A value without an offset is read as UTC.")] string isoDate,
        [Description("BCP 47 language tag of the prompt, for example hu, en, de or en-GB. Defaults to the invariant (English-like) culture.")] string? language = null,
        [Description("Output format: a .NET standard format (D long date, f long date with short time, g general, t short time, ...) or a custom pattern such as yyyy. MMMM d., dddd HH:mm. A single-letter custom pattern must be written with a leading %. Default: f.")] string? format = null,
        [Description("IANA time zone to convert to before formatting, for example Europe/Budapest. Defaults to Europe/Budapest.")] string? timeZone = null)
    {
        if (!DateTimeOffset.TryParse(isoDate, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal,
                out var value))
        {
            throw new ArgumentException(
                "isoDate must be an ISO 8601 date or date-time, for example 2026-11-26T10:00:00Z.");
        }

        return Format(value, language, format, timeZone);
    }

    /// <summary>Converts the value to the time zone and formats it with the culture of the language; shared with the tools that return formatted dates.</summary>
    public static FormattedDate Format(DateTimeOffset value, string? language, string? format, string? timeZone)
    {
        CultureInfo culture;
        try
        {
            culture = string.IsNullOrWhiteSpace(language)
                ? CultureInfo.InvariantCulture
                : CultureInfo.GetCultureInfo(language.Trim());
        }
        catch (CultureNotFoundException)
        {
            throw new ArgumentException($"Unknown language '{language}'. Use a BCP 47 tag such as hu or en-US.");
        }

        var zoneId = string.IsNullOrWhiteSpace(timeZone) ? DefaultTimeZone : timeZone.Trim();
        try
        {
            value = TimeZoneInfo.ConvertTime(value, TimeZoneInfo.FindSystemTimeZoneById(zoneId));
        }
        catch (Exception e) when (e is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            throw new ArgumentException($"Unknown time zone '{zoneId}'. Use an IANA ID such as Europe/Budapest.");
        }

        var pattern = string.IsNullOrWhiteSpace(format) ? "f" : format;
        string formatted;
        try
        {
            formatted = value.ToString(pattern, culture);
        }
        catch (FormatException)
        {
            throw new ArgumentException($"'{pattern}' is not a valid date format.");
        }

        return new FormattedDate(formatted, culture.Name, pattern, value.ToString("O", CultureInfo.InvariantCulture));
    }
}

/// <param name="Formatted">The localised, formatted date.</param>
/// <param name="Language">Culture used for names and ordering; empty for the invariant culture.</param>
/// <param name="Format">The format pattern that was applied.</param>
/// <param name="Iso">The date as ISO 8601 after time zone conversion.</param>
public sealed record FormattedDate(string Formatted, string Language, string Format, string Iso);
