using System;
using Newtonsoft.Json;

namespace SpectBackend.Entities.Disqus
{
    public class DisqusThread
    {
        [JsonProperty("clean_title")]
        public string CleanTitle { get; set; }
        public string Id { get; set; }
        public string SignedLink { get; set; }
        public DateTime CreatedAt { get; set; }
        
        [JsonProperty("raw_message")] public string RawMessage { get; set; }
        public string Link { get; set; }
        public string Slug { get; set; }
        public string Forum { get; set; }
        public string Title { get; set; }
        
        public string Message { get; set; }
    }
}