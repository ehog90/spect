using RestSharp.Deserializers;

namespace DisqusFinderCore.Entities
{
    public class DisqusResponse<T>
    {
        [DeserializeAs(Name = "code")] public int Code { get; set; }
        [DeserializeAs(Name = "response ")] public T Response { get; set; }
    }
}