using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using MongoDB.Bson.Serialization.Attributes;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
    [BsonIgnoreExtraElements]
    public class CommentChronologyRow : Comment
    {
        [BsonElement("replies")] public List<Comment> Replies { get; set; } = new();
    }

    public sealed record ChronologyCursor(DateTime Time, string DisqusId)
    {
        public static ChronologyCursor From(CommentBody body) => new(body.Time, body.DisqusId);

        public string Encode()
        {
            var raw = $"{Time.ToUniversalTime().Ticks}|{DisqusId}";
            return Convert.ToBase64String(Encoding.UTF8.GetBytes(raw))
                .TrimEnd('=').Replace('+', '-').Replace('/', '_');
        }

        public static bool TryParse(string value, out ChronologyCursor cursor)
        {
            cursor = null;
            var base64 = value.Replace('-', '+').Replace('_', '/');
            base64 = base64.PadRight(base64.Length + (4 - base64.Length % 4) % 4, '=');
            string raw;
            try
            {
                raw = Encoding.UTF8.GetString(Convert.FromBase64String(base64));
            }
            catch (FormatException)
            {
                return false;
            }

            var parts = raw.Split('|', 2);
            if (parts.Length != 2 || string.IsNullOrEmpty(parts[1]) || !long.TryParse(parts[0], out var ticks)
                || ticks < 0 || ticks > DateTime.MaxValue.Ticks)
                return false;

            cursor = new ChronologyCursor(new DateTime(ticks, DateTimeKind.Utc), parts[1]);
            return true;
        }
    }

    public class CommentChronology
    {
        public Comment Comment { get; private set; }

        public List<CommentChronology> Children { get; private set; }

        public int Level { get; private set; }

        public static CommentChronology Create(Comment comment, List<CommentChronology> chronologies, int level)
        {
            return new CommentChronology {Comment = comment, Children = chronologies, Level = level};
        }

        public Dictionary<string, int> GetParticipatedUsers()
        {
            var result = new Dictionary<string, int>();
            AccumulateUsers(result);
            return result;
        }

        internal void AccumulateUsers(Dictionary<string, int> acc)
        {
            var userId = Comment.CommentBody.Author.UserId;
            acc.TryGetValue(userId, out var count);
            acc[userId] = count + 1;
            foreach (var child in Children)
                child.AccumulateUsers(acc);
        }

        public static List<CommentChronology> InitTree(List<Comment> comments)
        {
            // Pre-group by parent for O(1) child lookup instead of O(n) scanning per node
            var byParent = comments
                .Where(x => !string.IsNullOrEmpty(x.ParentCommentId))
                .GroupBy(x => x.ParentCommentId)
                .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.CommentBody.Time).ToList());

            return comments
                .Where(x => string.IsNullOrEmpty(x.ParentCommentId))
                .OrderByDescending(x => x.CommentBody.Time)
                .Select(x => BuildTree(byParent, x, 0))
                .ToList();
        }

        public static List<CommentChronology> BuildPage(IEnumerable<CommentChronologyRow> roots)
        {
            var rootList = roots.ToList();
            var byParent = rootList
                .SelectMany(r => r.Replies)
                .Where(x => !string.IsNullOrEmpty(x.ParentCommentId))
                .GroupBy(x => x.ParentCommentId)
                .ToDictionary(g => g.Key, g => g.OrderByDescending(x => x.CommentBody.Time)
                    .ThenByDescending(x => x.CommentBody.DisqusId).ToList());

            return rootList.Select(r => BuildTree(byParent, r, 0)).ToList();
        }

        private static CommentChronology BuildTree(Dictionary<string, List<Comment>> byParent, Comment comment, int level)
        {
            byParent.TryGetValue(comment.CommentBody.DisqusId, out var children);
            var childNodes = children?.Select(c => BuildTree(byParent, c, level + 1)).ToList()
                             ?? new List<CommentChronology>();
            return Create(comment, childNodes, level);
        }
    }

    public class CommentChronologyView
    {
        public IEnumerable<CommentChronology> Chronology { get; set; }
        public SavedThread Thread { get; set; }

        /// <summary>Only present on the first page (no cursor); null on continuation pages.</summary>
        public Dictionary<string, int> ParticipatedUsers { get; set; }

        /// <summary>Pass as <c>cursor</c> to get the next page; null when there are no more root comments.</summary>
        public string NextCursor { get; set; }
    }
}