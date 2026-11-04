using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace SpectBackend.Utils
{
    /// <summary>
    /// Trigram keys for thread title/slug substring search. A thread's keys are the distinct 3-character
    /// substrings of its lowercased title and slug. Any literal substring of at least 3 characters found in
    /// either field has all of its trigrams among those keys, so they are a safe prefilter for the regex.
    /// </summary>
    public static class ThreadSearchKeys
    {
        private const int KeyLength = 3;
        private const int MaxQueryKeys = 16;

        // Only plain text is prefiltered: the search string is otherwise used as a raw regex pattern.
        private static readonly Regex LiteralSearch = new(@"^[\p{L}\p{N} _-]+$", RegexOptions.Compiled);

        public static List<string> Build(string cleanTitle, string slug)
        {
            var keys = new HashSet<string>(StringComparer.Ordinal);
            AddTrigrams(keys, cleanTitle);
            AddTrigrams(keys, slug);
            return keys.ToList();
        }

        public static bool TryGetQueryKeys(string searchString, out List<string> keys)
        {
            keys = null;
            if (string.IsNullOrEmpty(searchString) || searchString.Length < KeyLength ||
                !LiteralSearch.IsMatch(searchString))
                return false;

            var queryKeys = new HashSet<string>(StringComparer.Ordinal);
            AddTrigrams(queryKeys, searchString);
            // A subset of the trigrams is still a necessary condition, so capping only trades selectivity for planner cost.
            keys = queryKeys.Take(MaxQueryKeys).ToList();
            return true;
        }

        private static void AddTrigrams(ISet<string> keys, string text)
        {
            if (string.IsNullOrEmpty(text)) return;

            var lower = text.ToLowerInvariant();
            for (var i = 0; i + KeyLength <= lower.Length; i++)
                keys.Add(lower.Substring(i, KeyLength));
        }
    }
}
