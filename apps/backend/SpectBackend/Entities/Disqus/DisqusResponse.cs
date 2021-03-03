using RestSharp.Deserializers;

namespace SpectBackend.Entities.Disqus
{
    public class DisqusResponse<T>
    {
        [DeserializeAs(Name = "cursor")] public DisqusCursor Cursor { get; set; }
        [DeserializeAs(Name = "code")] public int Code { get; set; }
        [DeserializeAs(Name = "response")] public T Response { get; set; }
    }
}