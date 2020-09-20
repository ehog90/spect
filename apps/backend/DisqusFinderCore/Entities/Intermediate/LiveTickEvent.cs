using DisqusFinderCore.Entities.Stream;

namespace DisqusFinderCore.Entities.Intermediate
{
    public enum LiveTickEventType
    {
        COMMENT,
        TYPING,
        VOTE
    }

    public class LiveTickEvent
    {
        public LiveTickEventType EventType { get; set; }

        public int? VoteDirection { get; set; }

        public string ThreadId { get; set; }

        public string CommentId { get; set; }

        public static LiveTickEvent Of(StreamVoteEvent streamVoteEvent)
        {
            return new LiveTickEvent
            {
                VoteDirection = streamVoteEvent.Vote.Vote, CommentId = streamVoteEvent.Vote.CommentId,
                EventType = LiveTickEventType.VOTE, ThreadId = streamVoteEvent.Vote.ThreadId
            };
        }

        public static LiveTickEvent Of(StreamCommentEvent streamCommentEvent)
        {
            return new LiveTickEvent
            {
                VoteDirection = null, CommentId = streamCommentEvent.Comment.CommentBody.DisqusId,
                EventType = LiveTickEventType.COMMENT, ThreadId = streamCommentEvent.Comment.ThreadBody.ThreadId
            };
        }
    }
}