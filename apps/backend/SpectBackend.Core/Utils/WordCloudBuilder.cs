using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Lucene.Net.Analysis.Hu;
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

        public static async Task<Dictionary<string, int>> CountAsync(IAsyncCursor<string> messages,
            bool hungarianStem, CancellationToken cancellationToken)
        {
            var counts = new Dictionary<string, int>(StringComparer.Ordinal);
            var stemmer = hungarianStem ? new HungarianLightStemmer() : null;

            while (await messages.MoveNextAsync(cancellationToken))
            {
                foreach (var message in messages.Current)
                {
                    if (string.IsNullOrEmpty(message)) continue;

                    foreach (Match match in WordRegex.Matches(NoiseRegex.Replace(message, " ")))
                    {
                        var word = match.Value.ToLowerInvariant();
                        if (word.Length < MinWordLength) continue;
                        if (stemmer != null) word = Stem(stemmer, word);

                        counts[word] = counts.GetValueOrDefault(word) + 1;
                    }
                }
            }

            return counts;
        }

        private static string Stem(HungarianLightStemmer stemmer, string word)
        {
            var chars = word.ToCharArray();
            var length = stemmer.Stem(chars, chars.Length);
            return new string(chars, 0, length);
        }
    }
}
