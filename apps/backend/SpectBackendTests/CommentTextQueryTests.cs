using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Driver;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Utils;
using Xunit;

namespace SpectBackendTests
{
    public class CommentTextQueryTests
    {
        private static CommentTextQueryNode T(string text) => CommentTextQueryNode.ForContains(text);
        private static CommentTextQueryNode Not(CommentTextQueryNode node) => CommentTextQueryNode.ForNot(node);
        private static CommentTextQueryNode And(params CommentTextQueryNode[] nodes) => CommentTextQueryNode.ForAnd(nodes.ToList());
        private static CommentTextQueryNode Or(params CommentTextQueryNode[] nodes) => CommentTextQueryNode.ForOr(nodes.ToList());

        private static CommentTextQuery Create(CommentTextQueryNode node)
        {
            Assert.True(CommentTextQuery.TryCreate(node, out var query, out var error), error);
            return query;
        }

        private static string Error(CommentTextQueryNode node)
        {
            Assert.False(CommentTextQuery.TryCreate(node, out _, out var error));
            Assert.False(string.IsNullOrEmpty(error));
            return error;
        }

        private static readonly JsonSerializerOptions JsonOptions =
            new() { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

        private static string Json(CommentTextQueryNode node) => JsonSerializer.Serialize(node, JsonOptions);

        public static IEnumerable<object[]> Normalisations()
        {
            yield return [T("adó"), "\"adó\""];
            yield return [T("  Adó   "), "\"adó\""];
            yield return [T("Magyar   Nemzet"), "\"magyar nemzet\""];
            yield return [And(T("adó"), T("költségvetés")), "\"adó\" AND \"költségvetés\""];
            yield return [Or(T("adó"), T("járulék"), T("tb")), "\"adó\" OR \"járulék\" OR \"tb\""];
            yield return [And(Or(T("adó"), T("járulék")), T("tb")), "(\"adó\" OR \"járulék\") AND \"tb\""];
            yield return [And(T("adó"), Not(T("nyugdíj"))), "\"adó\" AND NOT \"nyugdíj\""];
            yield return [Not(Not(T("adó"))), "\"adó\""];
            yield return [And(T("adó"), Not(Or(T("nyugdíj"), T("segély")))), "\"adó\" AND NOT \"nyugdíj\" AND NOT \"segély\""];
            yield return [And(T("adó"), Not(And(T("nyugdíj"), T("segély")))), "\"adó\" AND (NOT \"nyugdíj\" OR NOT \"segély\")"];
            yield return [And(T("adó"), And(T("járulék"), And(T("tb")))), "\"adó\" AND \"járulék\" AND \"tb\""];
            yield return [Or(T("adó"), Or(T("járulék"), T("ADÓ"))), "\"adó\" OR \"járulék\""];
            yield return [Or(T("adó")), "\"adó\""];
            yield return [Or(And(T("adó"), Not(T("adó"))), T("járulék")), "\"járulék\""];
        }

        [Theory]
        [MemberData(nameof(Normalisations))]
        public void Normalises(CommentTextQueryNode node, string description)
        {
            Assert.Equal(description, Create(node).Description);
        }

        [Fact]
        public void A_single_term_is_a_query()
        {
            var query = Create(JsonSerializer.Deserialize<CommentTextQueryNode>("{\"contains\":\"Autis\"}"));
            Assert.Equal("{\"contains\":\"autis\"}", Json(query.Normalized));
            Assert.True(query.IsAnchored);
        }

        [Fact]
        public void Normalized_object_has_the_input_shape()
        {
            var query = Create(And(Or(T("Adó"), T("járulék")), Not(Or(T("nyugdíj"), T("nyugdíj")))));
            Assert.Equal(
                "{\"and\":[{\"or\":[{\"contains\":\"adó\"},{\"contains\":\"járulék\"}]},{\"not\":{\"contains\":\"nyugdíj\"}}]}",
                Json(query.Normalized));
            Assert.Equal(query, Create(query.Normalized));
        }

        public static IEnumerable<object[]> Invalid()
        {
            yield return [new CommentTextQueryNode()];
            yield return [new CommentTextQueryNode { Contains = "adó", Not = T("tb") }];
            yield return [CommentTextQueryNode.ForAnd([])];
            yield return [CommentTextQueryNode.ForOr([T("adó"), null])];
            yield return [T("a")];
            yield return [T("   ")];
            yield return [And(T("adó"), Not(T("Adó")))];
            yield return [Or(T("adó"), Not(T("adó")))];
        }

        [Theory]
        [MemberData(nameof(Invalid))]
        public void Rejects_invalid_queries(CommentTextQueryNode node)
        {
            Error(node);
        }

        [Fact]
        public void Rejects_null_query()
        {
            Assert.False(CommentTextQuery.TryCreate(null, out _, out _));
        }

        [Fact]
        public void Rejects_too_many_terms()
        {
            var node = CommentTextQueryNode.ForOr(Enumerable.Range(0, CommentTextQuery.MaxTerms + 1)
                .Select(i => T($"word{i}")).ToList());
            Assert.Contains("terms", Error(node));
        }

        [Fact]
        public void Rejects_too_deep_nesting()
        {
            var node = T("adó");
            for (var i = 0; i < 20; i++)
            {
                node = i % 2 == 0 ? And(node, T($"x{i}")) : Or(node, T($"x{i}"));
            }

            Assert.Contains("nested", Error(node));
        }

        [Fact]
        public void Error_names_the_invalid_node()
        {
            Assert.Contains("query.and[1]", Error(And(T("adó"), new CommentTextQueryNode())));
        }

        public static IEnumerable<object[]> Anchoring()
        {
            yield return [T("adó"), true];
            yield return [And(T("adó"), Not(T("nyugdíj"))), true];
            yield return [Not(T("adó")), false];
            yield return [Or(T("adó"), Not(T("nyugdíj"))), false];
        }

        [Theory]
        [MemberData(nameof(Anchoring))]
        public void Knows_whether_a_positive_term_is_required(CommentTextQueryNode node, bool anchored)
        {
            Assert.Equal(anchored, Create(node).IsAnchored);
        }

        [Fact]
        public void Search_needs_authors_or_forums_for_exclusions_only()
        {
            Assert.False(CommentTextQuery.TryCreateForSearch(Not(T("autó")), false, out _, out var error));
            Assert.Contains("userIds", error);
            Assert.True(CommentTextQuery.TryCreateForSearch(Not(T("autó")), true, out var query, out _));
            Assert.Equal("NOT \"autó\"", query.Description);
        }

        public static IEnumerable<object[]> Empty()
        {
            yield return [null];
            yield return [new CommentTextQueryNode()];
            yield return [CommentTextQueryNode.ForAnd([])];
            yield return [CommentTextQueryNode.ForOr([])];
        }

        [Theory]
        [MemberData(nameof(Empty))]
        public void Empty_query_is_no_text_condition_for_a_search(CommentTextQueryNode node)
        {
            Assert.True(CommentTextQuery.IsEmpty(node));
            Assert.True(CommentTextQuery.TryCreateForSearch(node, hasAuthorsOrForums: false, out var query, out var error));
            Assert.Null(query);
            Assert.Null(error);
        }

        [Fact]
        public void Only_the_top_level_may_be_empty()
        {
            Assert.False(CommentTextQuery.IsEmpty(And(T("adó"), new CommentTextQueryNode())));
            Assert.False(CommentTextQuery.TryCreateForSearch(And(T("adó"), new CommentTextQueryNode()), false, out _, out _));
            Assert.False(CommentTextQuery.IsEmpty(new CommentTextQueryNode { And = [], Or = [] }));
        }

        [Fact]
        public void Builds_from_plain_texts()
        {
            Assert.True(CommentTextQuery.TryFromTexts(["adó", "a.b"], matchAll: false, out var query, out _));
            Assert.Equal("\"adó\" OR \"a.b\"", query.Description);
            Assert.True(CommentTextQuery.TryFromTexts(["adó"], matchAll: true, out var single, out _));
            Assert.Equal("{\"contains\":\"adó\"}", Json(single.Normalized));
        }

        [Fact]
        public void Contains_matches_anywhere_not_only_the_whole_text()
        {
            var rendered = Create(T("Autis")).ToFilter().Render(new RenderArgs<Comment>(
                BsonSerializer.SerializerRegistry.GetSerializer<Comment>(), BsonSerializer.SerializerRegistry));
            var regex = rendered["comment.message.raw"].AsBsonRegularExpression;
            // No ^/$ anchors: the text may appear anywhere, also inside a longer word ("autista").
            Assert.Equal("autis", regex.Pattern);
            Assert.Contains("i", regex.Options);
            Assert.Matches(new System.Text.RegularExpressions.Regex(regex.Pattern,
                System.Text.RegularExpressions.RegexOptions.IgnoreCase), "Szerintem ő AUTISTA.");
        }

        [Fact]
        public void Filter_matches_terms_literally()
        {
            var filter = Create(And(T("a.b"), Not(T("c+")))).ToFilter();
            var json = filter.Render(new RenderArgs<Comment>(
                BsonSerializer.SerializerRegistry.GetSerializer<Comment>(), BsonSerializer.SerializerRegistry)).ToJson();
            Assert.Contains("a\\\\.b", json);
            Assert.Contains("$not", json);
            Assert.Contains("c\\\\+", json);
        }
    }
}
