using System.Linq;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Utils;
using Xunit;

namespace SpectBackendTests
{
    public class CommentSearchCriteriaTests
    {
        [Fact]
        public void NoCriterionIsValid()
        {
            Assert.True(CommentSearchCriteria.TryResolve(null, null, true, null, null, out var resolved, out var error), error);
            Assert.Null(resolved.TextQuery);
            Assert.Empty(resolved.UserIds);
            Assert.Empty(resolved.ForumIds);
        }

        [Fact]
        public void IdsAreTrimmedAndDistinct()
        {
            Assert.True(CommentSearchCriteria.TryResolve(null, null, true, [" 1 ", "1", "", "2"], ["f"], out var resolved, out _));
            Assert.Equal(["1", "2"], resolved.UserIds);
            Assert.Equal(["f"], resolved.ForumIds);
        }

        [Fact]
        public void QueryIsNormalised()
        {
            Assert.True(CommentSearchCriteria.TryParseQuery("{\"contains\":\"Adó\"}", out var node, out _));
            Assert.True(CommentSearchCriteria.TryResolveQuery(node, false, false, out var query, out var error), error);
            Assert.Equal("adó", query.Normalized.Contains);
        }

        [Fact]
        public void ExclusionOnlyNeedsScope()
        {
            CommentSearchCriteria.TryParseQuery("{\"not\":{\"contains\":\"autó\"}}", out var node, out _);
            Assert.False(CommentSearchCriteria.TryResolveQuery(node, false, false, out _, out var error));
            Assert.False(string.IsNullOrEmpty(error));
            Assert.True(CommentSearchCriteria.TryResolveQuery(node, false, true, out _, out _));
        }

        [Fact]
        public void EmptyQueryIsNoCondition()
        {
            CommentSearchCriteria.TryParseQuery("{}", out var node, out _);
            Assert.True(CommentSearchCriteria.TryResolveQuery(node, false, false, out var query, out _));
            Assert.Null(query);
        }

        [Fact]
        public void QueryAndTextsTogetherAreRejected()
        {
            CommentSearchCriteria.TryParseQuery("{\"contains\":\"adó\"}", out var node, out _);
            Assert.False(CommentSearchCriteria.TryResolve(node, ["x"], true, null, null, out _, out var error));
            Assert.Contains("not both", error);
        }

        [Fact]
        public void BadJsonIsRejected()
        {
            Assert.False(CommentSearchCriteria.TryParseQuery("{oops", out _, out var error));
            Assert.Equal(CommentSearchCriteria.InvalidQueryJson, error);
        }
    }
}
