using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using SpectBackend.Entities.RestRequests;
using SpectBackend.StaticData;
using SpectBackend.Utils;

namespace SpectBackend.Extensions
{
    public static class StringExtensions
    {
        public static bool IsRegorable(this string stringToCheck)
        {
            var lowerCased = stringToCheck.ToLowerInvariant();

            return !MentionData.ExcludeTokens.AsParallel().Any(s => lowerCased.Contains(s)) &&
                   MentionData.AllTokens.Any(s =>
                   {
                       return s.TokenKind switch
                       {
                           TokenKind.WORD => Regex.IsMatch(lowerCased, @"\b" + s.Token + @"\b"),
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