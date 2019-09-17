using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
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
            var userId = Comment.CommentBody.Author.UserId;
            var childrenUsers = Children.Select(c => c.GetParticipatedUsers()).SelectMany(x => x).Aggregate(
                new Dictionary<string, int>(),
                (acc, curr) =>
                {
                    if (acc.ContainsKey(curr.Key))
                    {
                        acc[curr.Key] += curr.Value;
                        return acc;
                    }

                    acc[curr.Key] = curr.Value;
                    return acc;
                });
            if (childrenUsers.ContainsKey(userId))
            {
                childrenUsers[userId] += 1;
                return childrenUsers;
            }

            childrenUsers[userId] = 1;
            return childrenUsers;
        }

        public static List<CommentChronology> InitTree(List<Comment> comments)
        {
            comments = comments.OrderByDescending(x => x.CommentBody.Time).ToList();
            var nonParented = comments.Where(x => string.IsNullOrEmpty(x.ParentCommentId)).ToList();
            var parented = comments.Where(x => !string.IsNullOrEmpty(x.ParentCommentId)).ToList();
            return nonParented.Select(x => BuildTree(parented, x, 0)).ToList();
        }

        private static CommentChronology BuildTree(List<Comment> comments, Comment firstComment, int level)
        {
            var children = comments.Where(x => x.ParentCommentId == firstComment.CommentBody.DisqusId).ToList();
            var rest = comments.Where(x =>
                x.ParentCommentId != firstComment.CommentBody.DisqusId &&
                x.CommentBody.DisqusId != firstComment.CommentBody.DisqusId).ToList();
            var childNodes = children.Select(c => BuildTree(rest, c, level + 1)).ToList();
            return Create(firstComment, childNodes, level);
        }
    }

    public class CommentChronologyView
    {
        public IEnumerable<CommentChronology> Chronology { get; set; }
        public SavedThread Thread { get; set; }

        public Dictionary<string, int> ParticipatedUsers { get; set; }
    }
}