using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;

namespace DisqusFinderCore.Entities.Stream
{
    public class StreamBaseEvent
    {
        public double MessageSize { get; set; }
    }

    public class StreamTypingEvent : StreamBaseEvent
    {
    }

    public class StreamCommentEvent : StreamBaseEvent
    {
        public StreamCommentEvent(Comment comment, WatchedForum watchedForum, string threadId, double messageSize)
        {
            Comment = comment;
            WatchedForum = watchedForum;
            ThreadId = threadId;
            MessageSize = messageSize;
        }

        public Comment Comment { get; }

        public WatchedForum WatchedForum { get; }

        public string ThreadId { get; }
    }

    public class StreamVoteEvent : StreamBaseEvent
    {
        public StreamVoteEvent(DisqusVote vote, double messageSize)
        {
            Vote = vote;
            MessageSize = messageSize;
        }
        public DisqusVote Vote { get;  }
    }
}