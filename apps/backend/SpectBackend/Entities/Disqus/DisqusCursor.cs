using RestSharp.Deserializers;

namespace SpectBackend.Entities.Disqus
{
    public class DisqusCursor
    {
        [DeserializeAs(Name = "prev")] public string Previous { get; set; }
        [DeserializeAs(Name = "hasNext")] public bool HasNext { get; set; }
        [DeserializeAs(Name = "next")] public string Next { get; set; }
        [DeserializeAs(Name = "hasPrev")] public bool HasPrevious { get; set; }
        [DeserializeAs(Name = "id")] public string Id { get; set; }
        [DeserializeAs(Name = "more")] public bool More { get; set; }
    }
}