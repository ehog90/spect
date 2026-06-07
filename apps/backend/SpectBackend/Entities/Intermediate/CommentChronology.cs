using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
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

        public Dictionary<string, int> ParticipatedUsers { get; set; }
    }
}