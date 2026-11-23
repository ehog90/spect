using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text.Encodings.Web;
using System.Text.Json;
using SpectBackend.Entities.RestRequests;

namespace SpectBackend.Utils
{
    public static class SavedSearchValidator
    {
        public const int MaxNameLength = 80;
        public const int MaxTexts = 20;
        public const int MaxTextLength = 500;
        public const int MaxIds = 50;

        public static bool TryNormalize(SavedSearchCreateRequest request, out string name, out SavedSearchQuery query,
            out Dictionary<string, string[]> errors)
        {
            var errorMap = new Dictionary<string, string[]>();
            name = request?.Name?.Trim();
            query = null;

            if (string.IsNullOrEmpty(name) || name.Length > MaxNameLength)
            {
                errorMap["name"] = [$"The name must be 1-{MaxNameLength} characters long."];
            }

            var source = request?.Query;
            if (source == null)
            {
                errorMap["query"] = ["The query is required."];
                errors = errorMap;
                return false;
            }

            var texts = source.Texts ?? [];
            var userIds = (source.UserIds ?? []).Distinct(StringComparer.Ordinal).ToList();
            var forumIds = (source.ForumIds ?? []).Distinct(StringComparer.Ordinal).ToList();

            if (texts.Count > MaxTexts)
            {
                errorMap["query.texts"] = [$"At most {MaxTexts} texts are allowed."];
            }
            else if (texts.Any(t => string.IsNullOrWhiteSpace(t) || t.Length > MaxTextLength))
            {
                errorMap["query.texts"] = [$"Each text must be 1-{MaxTextLength} characters long and not blank."];
            }

            if (userIds.Count > MaxIds || userIds.Any(string.IsNullOrEmpty))
            {
                errorMap["query.userIds"] = [$"At most {MaxIds} non-empty user ids are allowed."];
            }

            if (forumIds.Count > MaxIds || forumIds.Any(string.IsNullOrEmpty))
            {
                errorMap["query.forumIds"] = [$"At most {MaxIds} non-empty forum ids are allowed."];
            }

            if (source.Op is not ("AND" or "OR"))
            {
                errorMap["query.op"] = ["The operator must be AND or OR."];
            }

            if (texts.Count == 0 && userIds.Count == 0)
            {
                errorMap["query"] = ["At least one text or user id is required."];
            }

            errors = errorMap;
            if (errorMap.Count > 0)
            {
                return false;
            }

            query = new SavedSearchQuery
            {
                Texts = texts.ToList(),
                UserIds = userIds,
                ForumIds = forumIds,
                Op = source.Op
            };
            return true;
        }

        // SHA-256 (lowercase hex) of {"f":[...],"op":"...","t":[...],"u":[...]} with ordinally sorted arrays.
        // The operator is meaningless with fewer than two texts, so it is normalized to AND there.
        public static string ComputeQueryHash(SavedSearchQuery query)
        {
            using var stream = new System.IO.MemoryStream();
            using (var writer = new Utf8JsonWriter(stream,
                       new JsonWriterOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping }))
            {
                writer.WriteStartObject();
                WriteSortedArray(writer, "f", query.ForumIds);
                writer.WriteString("op", query.Texts.Count < 2 ? "AND" : query.Op);
                WriteSortedArray(writer, "t", query.Texts);
                WriteSortedArray(writer, "u", query.UserIds);
                writer.WriteEndObject();
            }

            return Convert.ToHexStringLower(SHA256.HashData(stream.ToArray()));
        }

        private static void WriteSortedArray(Utf8JsonWriter writer, string name, IEnumerable<string> values)
        {
            writer.WriteStartArray(name);
            foreach (var value in values.OrderBy(v => v, StringComparer.Ordinal))
            {
                writer.WriteStringValue(value);
            }

            writer.WriteEndArray();
        }
    }
}
