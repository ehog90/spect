using System.Net;
using System.Text.RegularExpressions;

namespace SpectBackend.Mcp.Tools;

/// <summary>
/// Strips what cannot name a place from a comment's text, to save tokens when the comments are read for places:
/// quoted lines (the parent comment repeated), HTML, links and extra whitespace. A comment with nothing left to read
/// is dropped by the caller.
/// </summary>
internal static partial class CommentTextCleaner
{
    /// <summary>Longest text kept per comment; a longer one is cut at a word and ends with an ellipsis.</summary>
    public const int MaxLength = 1500;

    [GeneratedRegex(@"<[^>]+>")]
    private static partial Regex HtmlTag();

    [GeneratedRegex(@"(https?://|www\.)\S+", RegexOptions.IgnoreCase)]
    private static partial Regex Url();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    /// <summary>The cleaned text, or null when fewer than three letters remain.</summary>
    public static string? Clean(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var lines = raw.Split('\n').Where(line => !line.TrimStart().StartsWith('>'));
        var text = string.Join(' ', lines);
        text = WebUtility.HtmlDecode(HtmlTag().Replace(text, " "));
        text = Url().Replace(text, " ");
        text = Whitespace().Replace(text, " ").Trim();
        if (text.Count(char.IsLetter) < 3)
        {
            return null;
        }

        if (text.Length > MaxLength)
        {
            var cut = text.LastIndexOf(' ', MaxLength);
            text = text[..(cut > MaxLength / 2 ? cut : MaxLength)] + "…";
        }

        return text;
    }
}
