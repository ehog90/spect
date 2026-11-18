using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using MongoDB.Driver;
using SpectBackend.Utils;
using Xunit;

namespace SpectBackendTests
{
    public class WordCloudBuilderTests
    {
        private sealed class FakeCursor : IAsyncCursor<string>
        {
            private readonly Queue<IEnumerable<string>> _batches;

            public FakeCursor(params IEnumerable<string>[] batches) => _batches = new Queue<IEnumerable<string>>(batches);

            public IEnumerable<string> Current { get; private set; } = Array.Empty<string>();

            public bool MoveNext(CancellationToken cancellationToken)
            {
                if (_batches.Count == 0) return false;
                Current = _batches.Dequeue();
                return true;
            }

            public Task<bool> MoveNextAsync(CancellationToken cancellationToken) =>
                Task.FromResult(MoveNext(cancellationToken));

            public void Dispose()
            {
            }
        }

        [Fact]
        public async Task CountsWordsCaseInsensitivelyAndSkipsUrlsEntitiesAndShortWords()
        {
            var counts = await WordCloudBuilder.CountAsync(
                new FakeCursor(new[] { "Jó a Kert, a kert jó &quot;kert&quot; https://example.com/kert kert" }),
                hungarianStem: false, CancellationToken.None);

            Assert.Equal(4, counts["kert"]);
            Assert.False(counts.ContainsKey("jó"));
            Assert.False(counts.ContainsKey("a"));
            Assert.False(counts.ContainsKey("quot"));
            Assert.False(counts.ContainsKey("https"));
        }

        [Fact]
        public async Task HungarianStemmingMergesCommonEndingsAndKeepsAccents()
        {
            var counts = await WordCloudBuilder.CountAsync(
                new FakeCursor(new[] { "házak házakban" }, new[] { "macskának macska kertek kert" }),
                hungarianStem: true, CancellationToken.None);

            Assert.Equal(2, counts["ház"]);
            Assert.Equal(2, counts["macska"]);
            Assert.Equal(2, counts["kert"]);
        }

        [Fact]
        public async Task HungarianStemmingLeavesShortStemsAndUnsuffixedWordsAlone()
        {
            var counts = await WordCloudBuilder.CountAsync(
                new FakeCursor(new[] { "katonák katona macskák macska kas" }),
                hungarianStem: true, CancellationToken.None);

            Assert.Equal(2, counts["katona"]);
            Assert.Equal(2, counts["macska"]);
            Assert.Equal(1, counts["kas"]);
        }
    }
}
