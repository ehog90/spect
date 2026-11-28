using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using MongoDB.Bson;
using MongoDB.Driver;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;

namespace SpectBackend.Utils
{
    /// <summary>
    /// A validated, normalised boolean text query over comment messages, built from a
    /// <see cref="CommentTextQueryNode"/> object: <c>{ "contains": "adó" }</c>, <c>{ "not": … }</c>,
    /// <c>{ "and": [ … ] }</c>, <c>{ "or": [ … ] }</c>. A single <c>contains</c> is a complete query.
    /// </summary>
    /// <remarks>
    /// <para>A <c>contains</c> term matches when the message contains it as plain text anywhere, also inside a longer
    /// word, case-insensitively; it is not an exact match and never a regular expression.</para>
    /// <para><see cref="TryCreate"/> normalises before anything reaches the database: whitespace inside terms is
    /// collapsed, terms are lower-cased (matching is case-insensitive anyway), NOT is pushed down to the terms (De
    /// Morgan, double negation removed), nested AND/OR of the same kind are flattened, duplicate operands are
    /// removed, an AND that contradicts itself (<c>x AND NOT x</c>) is dropped from an OR (and the query is rejected
    /// when nothing is left), an OR that accepts everything (<c>x OR NOT x</c>) is rejected, and single-operand
    /// groups are unwrapped. <see cref="Normalized"/> is the result as an object again, in the same shape.</para>
    /// </remarks>
    public sealed class CommentTextQuery
    {
        public const int MaxTerms = 20;
        public const int MaxDepth = 6;
        public const int MaxNodes = 100;
        public const int MinTermLength = 2;
        public const int MaxTermLength = 100;

        private CommentTextQuery(Node root)
        {
            Root = root;
            Description = Describe(root, null);
        }

        private Node Root { get; }

        /// <summary>
        /// Human-readable form of the normalised query, for example <c>("adó" OR "járulék") AND NOT "nyugdíj"</c>.
        /// For messages and logs only; queries are always given as objects.
        /// </summary>
        public string Description { get; }

        /// <summary>The normalised query as an object, in the <see cref="CommentTextQueryNode"/> shape.</summary>
        public CommentTextQueryNode Normalized => ToDto(Root);

        /// <summary>The distinct terms the query looks for (or excludes).</summary>
        public IReadOnlyList<string> Terms => Collect(Root).Select(term => term.Text).Distinct().ToList();

        /// <summary>
        /// True when every match must contain at least one positive term, so the database can stop scanning early
        /// enough. A query of exclusions only (<c>{ "not": { "contains": "autó" } }</c>) is not anchored.
        /// </summary>
        public bool IsAnchored => Anchored(Root);

        public override string ToString() => Description;

        public override bool Equals(object obj) => obj is CommentTextQuery other && other.Description == Description;

        public override int GetHashCode() => Description.GetHashCode(StringComparison.Ordinal);

        /// <summary>Validates and normalises a query object.</summary>
        /// <param name="node">The query.</param>
        /// <param name="query">The normalised query, or null when it is invalid.</param>
        /// <param name="error">Why the query is invalid, in plain English; null when it is valid.</param>
        public static bool TryCreate(CommentTextQueryNode node, out CommentTextQuery query, out string error)
        {
            query = null;
            error = null;
            if (node is null)
            {
                error = "The query is empty.";
                return false;
            }

            try
            {
                var nodeCount = 0;
                var raw = FromDto(node, "query", 0, ref nodeCount);
                var normalised = Normalize(raw, negate: false)
                                 ?? throw new FormatException(
                                     "The query contradicts itself (it requires a text and its absence at the same time).");
                if (Collect(normalised).Select(term => term.Text).Distinct().Count() > MaxTerms)
                {
                    throw new FormatException($"The query must not have more than {MaxTerms} different terms.");
                }

                if (Depth(normalised) > MaxDepth)
                {
                    throw new FormatException($"The query must not be nested deeper than {MaxDepth} levels.");
                }

                query = new CommentTextQuery(normalised);
                return true;
            }
            catch (FormatException exception)
            {
                error = exception.Message;
                return false;
            }
        }

        /// <summary>
        /// True when <paramref name="node"/> sets no condition at all: <c>null</c>, <c>{}</c>, <c>{ "and": [] }</c> or
        /// <c>{ "or": [] }</c>. A search treats it as "no text condition". Only the top level counts: an empty node
        /// inside another node is still an error.
        /// </summary>
        public static bool IsEmpty(CommentTextQueryNode node) =>
            node is null || node.Contains is null && node.Not is null &&
            (node.And is null || node.And.Count == 0) && (node.Or is null || node.Or.Count == 0) &&
            !(node.And is not null && node.Or is not null);

        /// <summary>
        /// <see cref="TryCreate"/> for a search. An empty query (<see cref="IsEmpty"/>) is valid and gives a null
        /// <paramref name="query"/>: no text condition, so the search lists the newest comments (of the given
        /// authors and forums, or of all forums). A query of exclusions only (<see cref="IsAnchored"/> false) is
        /// rejected unless the search is narrowed to authors or forums.
        /// </summary>
        public static bool TryCreateForSearch(CommentTextQueryNode node, bool hasAuthorsOrForums,
            out CommentTextQuery query, out string error)
        {
            if (IsEmpty(node))
            {
                query = null;
                error = null;
                return true;
            }

            if (!TryCreate(node, out query, out error))
            {
                return false;
            }

            if (!query.IsAnchored && !hasAuthorsOrForums)
            {
                query = null;
                error = "A query that only excludes texts needs userIds or forumIds; add a text it must contain.";
                return false;
            }

            return true;
        }

        /// <summary>
        /// A query that matches any (<paramref name="matchAll"/> false) or all of <paramref name="texts"/>, the form
        /// of the older <c>texts</c> + <c>contains</c> parameters. The texts are plain text.
        /// </summary>
        public static bool TryFromTexts(IEnumerable<string> texts, bool matchAll, out CommentTextQuery query,
            out string error)
        {
            var terms = texts.Select(CommentTextQueryNode.ForContains).ToList();
            var node = terms.Count == 1
                ? terms[0]
                : matchAll ? CommentTextQueryNode.ForAnd(terms) : CommentTextQueryNode.ForOr(terms);
            return TryCreate(node, out query, out error);
        }

        /// <summary>The MongoDB filter on <c>comment.message.raw</c> for this query.</summary>
        public FilterDefinition<Comment> ToFilter() => ToFilter(Root);

        private static FilterDefinition<Comment> ToFilter(Node node)
        {
            var filter = Builders<Comment>.Filter;
            return node switch
            {
                Term term => term.Negated
                    ? filter.Not(filter.Regex(x => x.CommentBody.Message.Raw, ToRegex(term.Text)))
                    : filter.Regex(x => x.CommentBody.Message.Raw, ToRegex(term.Text)),
                And all => filter.And(all.Operands.Select(ToFilter)),
                Or any => filter.Or(any.Operands.Select(ToFilter)),
                _ => throw new InvalidOperationException("The query is not normalised.")
            };
        }

        // Containment, not equality: the pattern has no ^ or $ anchors, so it matches anywhere in the message. The
        // text is matched literally: every regular expression character is escaped.
        private static BsonRegularExpression ToRegex(string text) => new(Regex.Escape(text), "is");

        // ---- Internal expression tree --------------------------------------------------------------------------

        private abstract record Node;

        private sealed record Term(string Text, bool Negated) : Node;

        private sealed record And(IReadOnlyList<Node> Operands) : Node
        {
            public bool Equals(And other) => other is not null && Operands.SequenceEqual(other.Operands);
            public override int GetHashCode() => Operands.Aggregate(17, (hash, operand) => hash * 31 + operand.GetHashCode());
        }

        private sealed record Or(IReadOnlyList<Node> Operands) : Node
        {
            public bool Equals(Or other) => other is not null && Operands.SequenceEqual(other.Operands);
            public override int GetHashCode() => Operands.Aggregate(19, (hash, operand) => hash * 31 + operand.GetHashCode());
        }

        /// <summary>Only in the raw tree; <see cref="Normalize"/> removes it.</summary>
        private sealed record Not(Node Operand) : Node;

        // ---- Object -> tree, with validation ------------------------------------------------------------------

        private static Node FromDto(CommentTextQueryNode node, string path, int depth, ref int nodeCount)
        {
            if (node is null)
            {
                throw new FormatException($"{path} is null.");
            }

            if (++nodeCount > MaxNodes)
            {
                throw new FormatException($"The query must not have more than {MaxNodes} nodes.");
            }

            if (depth > MaxDepth * 2)
            {
                throw new FormatException($"The query must not be nested deeper than {MaxDepth} levels.");
            }

            var set = (node.Contains is not null ? 1 : 0) + (node.Not is not null ? 1 : 0) +
                      (node.And is not null ? 1 : 0) + (node.Or is not null ? 1 : 0);
            if (set != 1)
            {
                throw new FormatException($"{path} must have exactly one of contains, not, and, or.");
            }

            if (node.Contains is not null)
            {
                return ToTerm(node.Contains, path);
            }

            if (node.Not is not null)
            {
                return new Not(FromDto(node.Not, path + ".not", depth + 1, ref nodeCount));
            }

            var (name, items) = node.And is not null ? ("and", node.And) : ("or", node.Or);
            if (items.Count == 0)
            {
                throw new FormatException($"{path}.{name} must not be empty.");
            }

            var operands = new List<Node>(items.Count);
            for (var i = 0; i < items.Count; i++)
            {
                operands.Add(FromDto(items[i], $"{path}.{name}[{i}]", depth + 1, ref nodeCount));
            }

            return name == "and" ? new And(operands) : new Or(operands);
        }

        private static Term ToTerm(string raw, string path)
        {
            // Matching is case-insensitive, so the lower-case form is the canonical one.
            var text = Regex.Replace(raw.Trim(), @"\s+", " ").ToLowerInvariant();
            if (text.Length < MinTermLength)
            {
                throw new FormatException($"{path}.contains must have at least {MinTermLength} characters.");
            }

            if (text.Length > MaxTermLength)
            {
                throw new FormatException($"{path}.contains must not be longer than {MaxTermLength} characters.");
            }

            return new Term(text, false);
        }

        // ---- Normalisation -------------------------------------------------------------------------------------

        /// <summary>Negation normal form with flattening, deduplication and contradiction checks. Null: unsatisfiable.</summary>
        private static Node Normalize(Node node, bool negate) => node switch
        {
            Term term => term with { Negated = term.Negated != negate },
            Not not => Normalize(not.Operand, !negate),
            // De Morgan: NOT (a AND b) = NOT a OR NOT b, NOT (a OR b) = NOT a AND NOT b.
            And all => Combine(all.Operands.Select(operand => Normalize(operand, negate)), isAnd: !negate),
            Or any => Combine(any.Operands.Select(operand => Normalize(operand, negate)), isAnd: negate),
            _ => throw new InvalidOperationException($"Unknown node {node}.")
        };

        /// <summary>A null operand is unsatisfiable: it voids an AND and is dropped from an OR.</summary>
        private static Node Combine(IEnumerable<Node> operands, bool isAnd)
        {
            var flat = new List<Node>();
            foreach (var operand in operands)
            {
                if (operand is null)
                {
                    if (isAnd)
                    {
                        return null;
                    }

                    continue;
                }

                var inner = (isAnd, operand) switch
                {
                    (true, And all) => all.Operands,
                    (false, Or any) => any.Operands,
                    _ => (IReadOnlyList<Node>)new[] { operand }
                };
                foreach (var item in inner)
                {
                    if (!flat.Contains(item))
                    {
                        flat.Add(item);
                    }
                }
            }

            // x AND NOT x can never match, which voids the AND. x OR NOT x always matches, which is useless as a
            // search, so the whole query is rejected.
            var terms = flat.OfType<Term>().ToList();
            if (terms.Any(term => terms.Contains(term with { Negated = !term.Negated })))
            {
                if (isAnd)
                {
                    return null;
                }

                throw new FormatException("The query matches every comment (it accepts a text and its absence).");
            }

            return flat.Count switch
            {
                0 => null,
                1 => flat[0],
                _ => isAnd ? new And(flat) : new Or(flat)
            };
        }

        private static IEnumerable<Term> Collect(Node node) => node switch
        {
            Term term => new[] { term },
            And all => all.Operands.SelectMany(Collect),
            Or any => any.Operands.SelectMany(Collect),
            _ => Array.Empty<Term>()
        };

        private static int Depth(Node node) => node switch
        {
            And all => 1 + all.Operands.Max(Depth),
            Or any => 1 + any.Operands.Max(Depth),
            _ => 0
        };

        private static bool Anchored(Node node) => node switch
        {
            Term term => !term.Negated,
            And all => all.Operands.Any(Anchored),
            Or any => any.Operands.All(Anchored),
            _ => false
        };

        // ---- Tree -> object / text -----------------------------------------------------------------------------

        private static CommentTextQueryNode ToDto(Node node) => node switch
        {
            Term { Negated: false } term => CommentTextQueryNode.ForContains(term.Text),
            Term term => CommentTextQueryNode.ForNot(CommentTextQueryNode.ForContains(term.Text)),
            And all => CommentTextQueryNode.ForAnd(all.Operands.Select(ToDto).ToList()),
            Or any => CommentTextQueryNode.ForOr(any.Operands.Select(ToDto).ToList()),
            _ => throw new InvalidOperationException("The query is not normalised.")
        };

        private static string Describe(Node node, Node parent) => node switch
        {
            Term term => (term.Negated ? "NOT " : string.Empty) + "\"" + term.Text + "\"",
            And all => string.Join(" AND ", all.Operands.Select(operand => Describe(operand, all))),
            // OR binds weaker than AND, so it needs parentheses inside an AND.
            Or any when parent is And => "(" + string.Join(" OR ", any.Operands.Select(operand => Describe(operand, any))) + ")",
            Or any => string.Join(" OR ", any.Operands.Select(operand => Describe(operand, any))),
            _ => throw new InvalidOperationException("The query is not normalised.")
        };
    }
}
