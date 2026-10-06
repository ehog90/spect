namespace SpectBackend.Entities.Disqus
{
    public class DisqusResponse<T>
    {
        public DisqusCursor Cursor { get; set; }
        public int Code { get; set; } 
        public T Response { get; set; }
    }
}