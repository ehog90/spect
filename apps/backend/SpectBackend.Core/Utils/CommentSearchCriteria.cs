using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using SpectBackend.Entities.RestRequests;

namespace SpectBackend.Utils
{
    /// <summary>
    /// The criteria of a comment or regoring search, resolved the same way for the REST API, the MCP server and the
    /// chat: IDs trimmed and made distinct, the text query object read, validated and normalised
    /// (<see cref="CommentTextQuery"/>). Comments and regorings share the document shape, so they share these rules.
    /// A search without any criterion is valid: it lists the newest comments (or regorings).
    /// </summary>
    public static class CommentSearchCriteria
    {
        public const string InvalidQueryJson =
            "query must be a JSON object: {\"contains\":\"…\"}, {\"not\":…}, {\"and\":[…]} or {\"or\":[…]}.";

        /// <summary>Trims the values, drops the blank ones and makes them distinct (ordinal, order kept).</summary>
        public static List<string> CleanIds(IEnumerable<string> values, int? max = null)
        {
            var cleaned = (values ?? Enumerable.Empty<string>())
                .Where(value => !string.IsNullOrWhiteSpace(value))
                .Select(value => value.Trim())
                .Distinct(StringComparer.Ordinal);
            return (max is { } take ? cleaned.Take(take) : cleaned).ToList();
        }

        /// <summary>Reads the JSON <c>query</c> parameter; a blank value is no query (null node).</summary>
        public static bool TryParseQuery(string json, out CommentTextQueryNode node, out string error)
        {
            node = null;
            error = null;
            if (string.IsNullOrWhiteSpace(json))
            {
                return true;
            }

            try
            {
                node = JsonSerializer.Deserialize<CommentTextQueryNode>(json);
                return true;
            }
            catch (JsonException)
            {
                error = InvalidQueryJson;
                return false;
            }
        }

        /// <summary>
        /// Validates and normalises the text query object. An empty query (null, <c>{}</c>, an empty <c>and</c> /
        /// <c>or</c>) is no text condition: <paramref name="textQuery"/> is null and it succeeds.
        /// </summary>
        /// <param name="otherTextsGiven">The older plain <c>texts</c> list was given too, which is not allowed.</param>
        /// <param name="hasAuthorsOrForums">A query of exclusions only needs an author or a forum.</param>
        public static bool TryResolveQuery(CommentTextQueryNode node, bool otherTextsGiven, bool hasAuthorsOrForums,
            out CommentTextQuery textQuery, out string error)
        {
            textQuery = null;
            error = null;
            if (CommentTextQuery.IsEmpty(node))
            {
                return true;
            }

            if (otherTextsGiven)
            {
                error = "Use either query or texts, not both.";
                return false;
            }

            return CommentTextQuery.TryCreateForSearch(node, hasAuthorsOrForums, out textQuery, out error);
        }

        /// <summary>
        /// All criteria of a search: the text query object, or the older plain <paramref name="texts"/> list
        /// (combined with <paramref name="matchAll"/>), and the author and forum IDs.
        /// </summary>
        public static bool TryResolve(CommentTextQueryNode query, IEnumerable<string> texts, bool matchAll,
            IEnumerable<string> userIds, IEnumerable<string> forumIds, out ResolvedSearch resolved, out string error)
        {
            var textList = CleanIds(texts);
            var userList = CleanIds(userIds);
            var forumList = CleanIds(forumIds);
            CommentTextQuery textQuery = null;
            error = null;
            var ok = true;
            if (!CommentTextQuery.IsEmpty(query))
            {
                ok = TryResolveQuery(query, textList.Count > 0, userList.Count > 0 || forumList.Count > 0,
                    out textQuery, out error);
            }
            else if (textList.Count > 0)
            {
                ok = CommentTextQuery.TryFromTexts(textList, matchAll, out textQuery, out error);
            }

            resolved = ok ? new ResolvedSearch(textQuery, userList, forumList) : null;
            return ok;
        }

        /// <summary>A resolved search; <see cref="TextQuery"/> is null when there is no text condition.</summary>
        public sealed record ResolvedSearch(CommentTextQuery TextQuery, List<string> UserIds, List<string> ForumIds);
    }
}
