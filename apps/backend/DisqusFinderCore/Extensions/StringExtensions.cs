using System;
using System.Linq;
using System.Text.RegularExpressions;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.StaticData;
using DisqusFinderCore.Utils;

namespace DisqusFinderCore.Extensions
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

        public static SearchCriteria ToSearchCriteria(this string searchString)
        {
            if (searchString == null) return SearchCriteria.GetRawSearchCriteria(string.Empty);

            var parts = searchString.Split(':');
            if (parts.Length != 2) return SearchCriteria.GetRawSearchCriteria(searchString);

            if (parts[0].Length == 0 || parts[1].Length == 0) return SearchCriteria.GetRawSearchCriteria(searchString);

            return SearchCriteria.GetUserKeywordSearchCriteria(parts[0], parts[1]);
        }
    }
}