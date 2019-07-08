using DisqusFinderCore.Entities.Mongo;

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
        public StreamCommentEvent(Comment comment, WatchedForum watchedForum, string threadId)
        {
            Comment = comment;
            WatchedForum = watchedForum;
            ThreadId = threadId;
        }

        public Comment Comment { get; }

        public WatchedForum WatchedForum { get; }

        public string ThreadId { get; }
    }

    public class StreamVoteEvent : StreamBaseEvent
    {
    }
}