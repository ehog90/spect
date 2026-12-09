using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using SpectBackend.Entities.RestRequests;
using SpectBackend.StaticData;
using SpectBackend.Utils;

namespace SpectBackend.Extensions
{
    public static class StringExtensions
    {
        private static readonly IReadOnlyDictionary<string, Regex> WordTokenRegexes =
            MentionData.AllTokens
                .Where(token => token.TokenKind == TokenKind.WORD)
                .ToDictionary(token => token.Token, token => new Regex(
                    $@"\b{Regex.Escape(token.Token)}\b",
                    RegexOptions.Compiled | RegexOptions.CultureInvariant));

        public static bool IsRegorable(this string stringToCheck)
        {
            var lowerCased = stringToCheck.ToLowerInvariant();

            return !MentionData.ExcludeTokens.Any(s => lowerCased.Contains(s)) &&
                   MentionData.AllTokens.Any(s =>
                   {
                       return s.TokenKind switch
                       {
                           TokenKind.WORD => WordTokenRegexes[s.Token].IsMatch(lowerCased),
                           TokenKind.CONTAINS => lowerCased.Contains(s.Token),
                           _ => lowerCased.Contains(s.Token)
                       };
                   });
        }

        public static bool IsContainsVerticallyAndUpperCase(this string stringToCheck, string check)
        {
            var checkStr = check.ToVerticalAndUpperCase();
            return stringToCheck.Contains(checkStr);
        }

        public static string ToSlug(this string stringToSlug)
        {
            return UrlSlugger.ToUrlSlug(stringToSlug);
        }

        public static string ToVerticalAndUpperCase(this string stringToVerticalAndUppercase)
        {
            return string.Join("\n", stringToVerticalAndUppercase.ToUpperInvariant().ToCharArray());
        }

        public static string RemoveHtml(this string input)
        {
            return Regex.Replace(input, "<.*?>", string.Empty);
        }

        public static string GenerateFolderStructureFromString(this string str, int firstChars = 9, int parts = 3)
        {
            var firstCharsStr = str.Substring(0, firstChars);
            return Path.Join(Enumerable.Range(0, firstCharsStr.Length / parts)
                .Select(i => firstCharsStr.Substring(i * parts, parts)).ToArray());
        }
    }
}