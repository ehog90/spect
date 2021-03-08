using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.Stream;

namespace SpectBackend.Entities.Intermediate
{
    public enum TickEventType
    {
        COMMENT,
        TYPING,
        VOTE
    }

    public class TickEvent
    {
        public TickEventType EventType { get; set; }

        public int? VoteDirection { get; set; }

        public string ThreadId { get; set; }

        public string CommentId { get; set; }

        public static TickEvent Of(DisqusVote disqusVote)
        {
            return new TickEvent
            {
                VoteDirection = disqusVote.Vote, CommentId = disqusVote.CommentId,
                EventType = TickEventType.VOTE, ThreadId = disqusVote.ThreadId
            };
        }

        public static TickEvent Of(Comment comment)
        {
            return new TickEvent
            {
                VoteDirection = null, CommentId = comment.CommentBody.DisqusId,
                EventType = TickEventType.COMMENT, ThreadId = comment.ThreadBody.ThreadId
            };
        }
    }
}