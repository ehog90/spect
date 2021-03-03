using RestSharp.Deserializers;

namespace SpectBackend.Entities.Disqus
{
    public class DisqusAvatar
    {
        [DeserializeAs(Name = "small")] public DisqusAvatarLinks Small { get; set; }
        [DeserializeAs(Name = "isCustom")] public bool IsCustom { get; set; }
        [DeserializeAs(Name = "permalink")] public string Permalink { get; set; }
        [DeserializeAs(Name = "cache")] public string Cache { get; set; }
        [DeserializeAs(Name = "large")] public DisqusAvatarLinks Large { get; set; }
    }
}