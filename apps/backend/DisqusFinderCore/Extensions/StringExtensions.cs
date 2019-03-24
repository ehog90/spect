using System.Linq;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Utils;

namespace DisqusFinderCore.Extensions
{
    public static class StringExtensions
    {
        public static readonly string[] SimpleRegoringTokens =
        {
            "regor", "r3gor", "r3g0r", "регор", "reg*r", "búzgor", "robur",
            "regospy", "regospect", "grepor", "redzs", "reddzs", "redzsi", "pedor"
        };

        public static readonly string[] RegorDoxTokens =
        {
            "ujj bence", "bence ujj", "ehog90", "ehog.hu", "körösfői u.", "körösfői utca", "ujj consulting",
            "korosfoi u.", "korosfoi uca", "ujjbence", "benceujj", "66LPP", "bence.ujj", "ujj.bence"
        };

        public static readonly string[] RegorAllWatchedTokens = SimpleRegoringTokens.Concat(RegorDoxTokens).ToArray();

        public static readonly string[] RegorExcludeTokens = {"gregor"};


        public static bool IsRegorable(this string stringToCheck)
        {
            var lowerCased = stringToCheck.ToLowerInvariant();
            return !RegorExcludeTokens.AsParallel().Any(s => lowerCased.Contains(s)) &&
                   RegorAllWatchedTokens.Any(s => lowerCased.Contains(s));
        }

        public static string ToSlug(this string stringToSlug)
        {
            return UrlSlugger.ToUrlSlug(stringToSlug);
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