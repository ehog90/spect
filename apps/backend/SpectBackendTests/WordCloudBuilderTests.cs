using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using SpectBackend.Utils;
using Xunit;

namespace SpectBackendTests
{
    public class WordCloudBuilderTests
    {
        [Fact]
        public void CountsWordsCaseInsensitivelyAndSkipsUrlsEntitiesAndShortWords()
        {
            var counts = WordCloudBuilder.Count(
                new[] { "Jó a Kert, a kert jó &quot;kert&quot; https://example.com/kert kert" },
                hungarianStem: false, CancellationToken.None);

            Assert.Equal(4, counts["kert"]);
            Assert.False(counts.ContainsKey("jó"));
            Assert.False(counts.ContainsKey("a"));
            Assert.False(counts.ContainsKey("quot"));
            Assert.False(counts.ContainsKey("https"));
        }

        [Fact]
        public void HungarianStemmingMergesCommonEndingsAndKeepsAccents()
        {
            var counts = WordCloudBuilder.Count(
                new[] { "házak házakban", "macskának macska kertek kert" },
                hungarianStem: true, CancellationToken.None);

            Assert.Equal(2, counts["ház"]);
            Assert.Equal(2, counts["macska"]);
            Assert.Equal(2, counts["kert"]);
        }

        [Fact]
        public void HungarianStemmingLeavesShortStemsAndUnsuffixedWordsAlone()
        {
            var counts = WordCloudBuilder.Count(
                new[] { "katonák katona macskák macska kas" },
                hungarianStem: true, CancellationToken.None);

            Assert.Equal(2, counts["katona"]);
            Assert.Equal(2, counts["macska"]);
            Assert.Equal(1, counts["kas"]);
        }
    }
}

