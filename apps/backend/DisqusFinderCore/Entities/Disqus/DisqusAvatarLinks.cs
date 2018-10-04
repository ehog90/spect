using RestSharp.Deserializers;

namespace DisqusFinderCore.Entities
{
    public class DisqusAvatarLinks
    {
        [DeserializeAs(Name = "permalink")] public string Permalink { get; set; }
        [DeserializeAs(Name = "cache")] public string Cache { get; set; }
    }
}