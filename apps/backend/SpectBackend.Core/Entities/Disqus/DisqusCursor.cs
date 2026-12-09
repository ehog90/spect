using Newtonsoft.Json;

namespace SpectBackend.Entities.Disqus
{
    public class DisqusCursor
    {
        [JsonProperty("prev")]
        public string Previous { get; set; } 
        public bool HasNext { get; set; }
        public string Next { get; set; }
        public bool HasPrev { get; set; }
        public string Id { get; set; }
        public bool More { get; set; }
    }
}