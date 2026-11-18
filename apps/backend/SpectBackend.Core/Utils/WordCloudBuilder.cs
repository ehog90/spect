using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using MongoDB.Driver;

namespace SpectBackend.Utils
{
    public static class WordCloudBuilder
    {
        private const int MinWordLength = 3;

        // URLs and HTML entities (e.g. &quot;) are removed so they do not become words.
        private static readonly Regex NoiseRegex =
            new(@"https?://\S+|&#?\w+;", RegexOptions.IgnoreCase | RegexOptions.Compiled);

        private static readonly Regex WordRegex = new(@"\p{L}+", RegexOptions.Compiled);

        // Inflectional endings (case, plural, possessive, person), sorted longest-first so the longest match wins.
        // Single letters (-k, -t, -n, -m, -d) are left out because they would cut too many ordinary words.
        private static readonly string[] HungarianSuffixes = new[]
        {
            "ival", "ivel", "atok", "etek", "ötök", "ink", "unk", "ünk", "juk", "jük",
            "nak", "nek", "ban", "ben", "ból", "ből", "ról", "ről", "tól", "től", "hoz", "hez", "höz", "nál", "nél",
            "val", "vel", "ért", "kor", "ig", "ra", "re", "ba", "be", "on", "en", "ön", "ot", "et", "öt", "at",
            "ok", "ek", "ök", "ak", "ik", "ól", "ől", "im", "id", "ja", "je", "ai", "ei", "ái", "éi"
        }
            .Distinct()
            .OrderByDescending(s => s.Length)
            .ToArray();

        private const int MinStemLength = 3;
        private const int MaxSuffixesStripped = 2;

        public static async Task<Dictionary<string, int>> CountAsync(IAsyncCursor<string> messages,
            bool hungarianStem, CancellationToken cancellationToken)
        {
            var counts = new Dictionary<string, int>(StringComparer.Ordinal);

            while (await messages.MoveNextAsync(cancellationToken))
            {
                foreach (var message in messages.Current)
                {
                    if (string.IsNullOrEmpty(message)) continue;

                    foreach (Match match in WordRegex.Matches(NoiseRegex.Replace(message, " ")))
                    {
                        var word = match.Value.ToLowerInvariant();
                        if (word.Length < MinWordLength) continue;
                        if (hungarianStem) word = StripHungarianSuffixes(word);

                        counts[word] = counts.GetValueOrDefault(word) + 1;
                    }
                }
            }

            return counts;
        }

        // Removes up to MaxSuffixesStripped endings, keeping at least MinStemLength letters. Accents are left as written.
        private static string StripHungarianSuffixes(string word)
        {
            // Plurals of -a nouns lengthen the vowel (katona -> katonák), so the stem gets its -a back.
            if (word.EndsWith("ák", StringComparison.Ordinal) && word.Length - 2 >= MinStemLength)
                word = word[..^2] + "a";

            var original = word;
            for (var i = 0; i < MaxSuffixesStripped; i++)
            {
                var suffix = Array.Find(HungarianSuffixes,
                    s => word.EndsWith(s, StringComparison.Ordinal) && word.Length - s.Length >= MinStemLength);
                if (suffix == null) break;
                word = word[..^suffix.Length];
            }

            // A long vowel before a removed ending shortens (macskának -> macska), as for the -ák plural above.
            if (word.Length != original.Length)
            {
                if (word.EndsWith('á')) word = word[..^1] + "a";
                else if (word.EndsWith('é')) word = word[..^1] + "e";
            }

            return word;
        }
    }
}
