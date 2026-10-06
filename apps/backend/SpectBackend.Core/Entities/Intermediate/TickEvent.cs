using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
    public enum TickEventType
    {
        COMMENT,
        TYPING,
        VOTE,
        MEDIA
    }

    public sealed record TickEvent
    {
        public TickEventType EventType { get; init; }

        public int? VoteDirection { get; init; }

        public string ThreadId { get; init; }

        public string CommentId { get; init; }

        public string MediaPath { get; init; }

        public string SourceUrl { get; init; }

        public string UserName { get; init; }

        public bool? Typing { get; init; }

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

        public static TickEvent OfTyping(TypingSignal signal)
        {
            return new TickEvent
            {
                EventType = TickEventType.TYPING, ThreadId = signal.Thread, CommentId = signal.Post,
                Typing = signal.Typing
            };
        }
    }
}