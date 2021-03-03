using RestSharp.Deserializers;

namespace SpectBackend.Entities.Disqus
{
    public class DisqusAvatarLinks
    {
        [DeserializeAs(Name = "permalink")] public string Permalink { get; set; }
        [DeserializeAs(Name = "cache")] public string Cache { get; set; }
    }
}