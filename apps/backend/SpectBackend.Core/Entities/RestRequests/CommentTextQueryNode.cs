using System.Collections.Generic;
using System.ComponentModel;
using System.Text.Json.Serialization;

namespace SpectBackend.Entities.RestRequests
{
    /// <summary>
    /// One node of a boolean comment text query. Exactly one property is set:
    /// <c>{ "contains": "adó" }</c> matches comments whose text contains it anywhere (not an exact match),
    /// <c>{ "not": node }</c> negates a node, <c>{ "and": [nodes] }</c> requires all, <c>{ "or": [nodes] }</c> any.
    /// A single <c>contains</c> is a complete query.
    /// </summary>
    /// <example>
    /// <c>{ "and": [ { "or": [ { "contains": "adó" }, { "contains": "járulék" } ] }, { "not": { "contains": "nyugdíj" } } ] }</c>
    /// </example>
    [Description("A boolean comment text query node. Set exactly one of contains, not, and, or. A single { \"contains\": \"...\" } is a complete query.")]
    public sealed class CommentTextQueryNode
    {
        [JsonPropertyName("contains")]
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        [Description("Plain text the comment must contain: it matches when the text appears anywhere in the comment, case-insensitively, also inside a longer word (so a word stem matches its inflected forms). It is not an exact match and not a regular expression.")]
        public string Contains { get; set; }

        [JsonPropertyName("not")]
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        [Description("A node the comment must not match, for example { \"contains\": \"nyugdíj\" } for comments that do not contain that text.")]
        public CommentTextQueryNode Not { get; set; }

        [JsonPropertyName("and")]
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        [Description("Nodes the comment must all match.")]
        public List<CommentTextQueryNode> And { get; set; }

        [JsonPropertyName("or")]
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        [Description("Nodes of which the comment must match at least one.")]
        public List<CommentTextQueryNode> Or { get; set; }

        public static CommentTextQueryNode ForContains(string text) => new() { Contains = text };
        public static CommentTextQueryNode ForNot(CommentTextQueryNode node) => new() { Not = node };
        public static CommentTextQueryNode ForAnd(List<CommentTextQueryNode> nodes) => new() { And = nodes };
        public static CommentTextQueryNode ForOr(List<CommentTextQueryNode> nodes) => new() { Or = nodes };
    }
}
