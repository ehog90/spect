using RestSharp.Deserializers;

namespace SpectBackend.Entities.Disqus
{
    public class DisqusMedia
    {
        [DeserializeAs(Name = "providerName")] public string ProviderName { get; set; }

        [DeserializeAs(Name = "resolvedUrl")] public string ResolvedUrl { get; set; }

        [DeserializeAs(Name = "thumbnailUrl")] public string ThumbnailUrl { get; set; }

        [DeserializeAs(Name = "mediaType")] public string MediaType { get; set; }

        [DeserializeAs(Name = "id")] public string Id { get; set; }

        [DeserializeAs(Name = "title")] public string Title { get; set; }
    }
}