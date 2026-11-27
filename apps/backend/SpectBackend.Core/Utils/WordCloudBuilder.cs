using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using MongoDB.Driver;
using SpectBackend.Entities.Intermediate;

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

        private const string HungarianStemExceptionsResource = "hungarian-stem-exceptions.txt";
        private const string HungarianCommonWordsResource = "hungarian-common-words.txt";

        // Loaded once when the type is first used. Exceptions are kept as written instead of being stemmed.
        private static readonly HashSet<string> HungarianStemExceptions = LoadWordList(HungarianStemExceptionsResource);

        // Lines in the form "word=stem" map a word to a fixed stem, bypassing suffix stripping.
        private static readonly Dictionary<string, string> HungarianStemOverrides = LoadStemOverrides(HungarianStemExceptionsResource);

        // Common words are never counted. They are matched on the lowercase surface form, before stemming.
        private static readonly HashSet<string> HungarianCommonWords = LoadWordList(HungarianCommonWordsResource);

        // Static fields are initialized on first access, so the host calls this at startup to read both lists up front.
        public static void Preload() => _ = HungarianStemExceptions.Count + HungarianCommonWords.Count;

        private static HashSet<string> LoadWordList(string resourceName) =>
            new(ReadEntryLines(resourceName).Where(line => !line.Contains('=')).Select(line => line.ToLowerInvariant()),
                StringComparer.Ordinal);

        private static Dictionary<string, string> LoadStemOverrides(string resourceName)
        {
            var overrides = new Dictionary<string, string>(StringComparer.Ordinal);
            foreach (var line in ReadEntryLines(resourceName))
            {
                var parts = line.Split('=', 2);
                if (parts.Length == 2)
                    overrides[parts[0].Trim().ToLowerInvariant()] = parts[1].Trim().ToLowerInvariant();
            }

            return overrides;
        }

        // Returns the trimmed non-empty lines of an embedded resource, skipping # comments.
        private static List<string> ReadEntryLines(string resourceName)
        {
            using var stream = typeof(WordCloudBuilder).Assembly.GetManifestResourceStream(resourceName)
                ?? throw new InvalidOperationException($"Embedded resource '{resourceName}' was not found.");
            using var reader = new StreamReader(stream);

            var lines = new List<string>();
            while (reader.ReadLine() is { } line)
            {
                line = line.Trim();
                if (line.Length == 0 || line[0] == '#') continue;
                lines.Add(line);
            }

            return lines;
        }

        // Batches below this size are counted on the calling thread; the parallel setup costs more than it saves.
        private const int MinMessagesForParallel = 256;

        // The cursor is read sequentially (it is not thread-safe); each large batch is then counted in parallel chunks.
        public static async Task<Dictionary<string, int>> CountAsync(IAsyncCursor<string> messages,
            bool hungarianStem, CancellationToken cancellationToken)
        {
            var counts = new Dictionary<string, int>(StringComparer.Ordinal);

            while (await messages.MoveNextAsync(cancellationToken))
            {
                var batch = messages.Current as IList<string> ?? messages.Current.ToList();

                if (batch.Count < MinMessagesForParallel)
                {
                    CountInto(batch, 0, batch.Count, hungarianStem, counts);
                    continue;
                }

                var chunkSize = (int)Math.Ceiling(batch.Count / (double)Environment.ProcessorCount);
                var chunkCount = (batch.Count + chunkSize - 1) / chunkSize;
                var partials = new Dictionary<string, int>[chunkCount];

                Parallel.For(0, chunkCount, new ParallelOptions { CancellationToken = cancellationToken }, i =>
                {
                    var start = i * chunkSize;
                    var partial = new Dictionary<string, int>(StringComparer.Ordinal);
                    CountInto(batch, start, Math.Min(start + chunkSize, batch.Count), hungarianStem, partial);
                    partials[i] = partial;
                });

                foreach (var partial in partials)
                {
                    foreach (var (word, count) in partial)
                        counts[word] = counts.GetValueOrDefault(word) + count;
                }
            }

            return counts;
        }

        /// <summary>
        /// Counts words per day in a single pass. Index 0 is the day ending at <paramref name="endUtc"/> (exclusive),
        /// index 1 the day before it, and so on. Comments outside the <paramref name="dayCount"/> days are ignored.
        /// </summary>
        public static async Task<Dictionary<string, int>[]> CountPerDayAsync(IAsyncCursor<CommentTimeMessage> comments,
            DateTime endUtc, int dayCount, bool hungarianStem, CancellationToken cancellationToken)
        {
            var days = new Dictionary<string, int>[dayCount];
            for (var i = 0; i < dayCount; i++) days[i] = new Dictionary<string, int>(StringComparer.Ordinal);

            while (await comments.MoveNextAsync(cancellationToken))
            {
                // Each day owns its dictionary, so groups can be counted in parallel without locking.
                var groups = comments.Current
                    .Where(c => c.Time < endUtc)
                    .Select(c => (Index: (int)(((endUtc - c.Time).Ticks - 1) / TimeSpan.TicksPerDay), Message: c.Raw))
                    .Where(x => x.Index < dayCount)
                    .GroupBy(x => x.Index)
                    .ToList();

                void CountGroup(IGrouping<int, (int Index, string Message)> g)
                {
                    var messages = g.Select(x => x.Message).ToList();
                    CountInto(messages, 0, messages.Count, hungarianStem, days[g.Key]);
                }

                if (groups.Sum(g => g.Count()) < MinMessagesForParallel)
                    foreach (var g in groups) CountGroup(g);
                else
                    Parallel.ForEach(groups, new ParallelOptions { CancellationToken = cancellationToken },
                        CountGroup);
            }

            return days;
        }

        /// <summary>Returns <c>added − removed</c> per word, leaving out words whose count is unchanged.</summary>
        public static Dictionary<string, int> Diff(Dictionary<string, int> added, Dictionary<string, int> removed)
        {
            var delta = new Dictionary<string, int>(added, StringComparer.Ordinal);
            foreach (var (word, count) in removed)
            {
                var value = delta.GetValueOrDefault(word) - count;
                if (value == 0) delta.Remove(word);
                else delta[word] = value;
            }

            return delta;
        }

        private static void CountInto(IList<string> messages, int start, int end, bool hungarianStem,
            Dictionary<string, int> counts)
        {
            for (var i = start; i < end; i++)
            {
                var message = messages[i];
                if (string.IsNullOrEmpty(message)) continue;

                foreach (Match match in WordRegex.Matches(NoiseRegex.Replace(message, " ")))
                {
                    var word = match.Value.ToLowerInvariant();
                    if (word.Length < MinWordLength || HungarianCommonWords.Contains(word)) continue;
                    if (hungarianStem) word = StripHungarianSuffixes(word);

                    counts[word] = counts.GetValueOrDefault(word) + 1;
                }
            }
        }

        // Removes up to MaxSuffixesStripped endings, keeping at least MinStemLength letters. Accents are left as written.
        private static string StripHungarianSuffixes(string word)
        {
            if (HungarianStemOverrides.TryGetValue(word, out var fixedStem)) return fixedStem;
            if (HungarianStemExceptions.Contains(word)) return word;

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
