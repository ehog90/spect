namespace DisqusFinderCore.Entities.Stream
{
    public class StreamBase
    {
        public double MessageSize { get; set; }
    }

    public class StreamTyping : StreamBase
    {
    }

    public class StreamPost : StreamBase
    {
    }

    public class StreamVote : StreamBase
    {
    }
}