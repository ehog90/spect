using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Stream
{
    public class StreamBase
    {
        public double MessageSize { get; set; }
    }

    public class StreamTyping : StreamBase
    {
    }

    public class StreamComment : StreamBase
    {
        public Comment Comment { get; set; }
    }

    public class StreamVote : StreamBase
    {
    }
}