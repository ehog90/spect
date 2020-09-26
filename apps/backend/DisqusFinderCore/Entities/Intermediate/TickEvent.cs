using DisqusFinderCore.Entities.Stream;

namespace DisqusFinderCore.Entities.Intermediate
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

        public static TickEvent Of(StreamVoteEvent streamVoteEvent)
        {
            return new TickEvent
            {
                VoteDirection = streamVoteEvent.Vote.Vote, CommentId = streamVoteEvent.Vote.CommentId,
                EventType = TickEventType.VOTE, ThreadId = streamVoteEvent.Vote.ThreadId
            };
        }

        public static TickEvent Of(StreamCommentEvent streamCommentEvent)
        {
            return new TickEvent
            {
                VoteDirection = null, CommentId = streamCommentEvent.Comment.CommentBody.DisqusId,
                EventType = TickEventType.COMMENT, ThreadId = streamCommentEvent.Comment.ThreadBody.ThreadId
            };
        }
    }
}