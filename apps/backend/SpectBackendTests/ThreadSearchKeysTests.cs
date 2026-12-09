using System.Collections.Generic;
using System.Linq;
using SpectBackend.Utils;
using Xunit;

namespace SpectBackendTests
{
    public class ThreadSearchKeysTests
    {
        [Fact]
        public void Build_ProducesDistinctLowercaseTrigramsFromTitleAndSlug()
        {
            var keys = ThreadSearchKeys.Build("Hello", "hello-world");

            Assert.Equal(keys.Distinct().Count(), keys.Count);
            Assert.Contains("hel", keys);
            Assert.Contains("lo-", keys);
            Assert.Contains("rld", keys);
            Assert.DoesNotContain("Hel", keys);
        }

        [Fact]
        public void Build_TextShorterThanThreeCharacters_ProducesNoKeys()
        {
            Assert.Empty(ThreadSearchKeys.Build("ab", null));
        }

        [Fact]
        public void TryGetQueryKeys_LiteralAtLeastThreeCharacters_ReturnsTrueWithLowercaseTrigrams()
        {
            var found = ThreadSearchKeys.TryGetQueryKeys("Hello World", out var keys);

            Assert.True(found);
            Assert.Contains("hel", keys);
            Assert.Contains("o w", keys);
        }

        [Fact]
        public void TryGetQueryKeys_TooShort_ReturnsFalse()
        {
            Assert.False(ThreadSearchKeys.TryGetQueryKeys("ab", out _));
        }

        [Theory]
        [InlineData("a.*b")]
        [InlineData("c++")]
        [InlineData("foo|bar")]
        [InlineData("(abc)")]
        [InlineData("a/b")]
        public void TryGetQueryKeys_RegexSyntax_ReturnsFalse(string search)
        {
            Assert.False(ThreadSearchKeys.TryGetQueryKeys(search, out _));
        }

        [Fact]
        public void TryGetQueryKeys_ManyDistinctTrigrams_CapsKeysToSubset()
        {
            var search = "abcdefghijklmnopqrstuvwxyz";

            Assert.True(ThreadSearchKeys.TryGetQueryKeys(search, out var keys));
            Assert.True(keys.Count <= 16);
            Assert.All(keys, key => Assert.Contains(key, ThreadSearchKeys.Build(search, null)));
        }
    }
}
