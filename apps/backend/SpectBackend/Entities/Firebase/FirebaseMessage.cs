using System.Collections.Generic;
using Newtonsoft.Json;

namespace SpectBackend.Entities.Firebase
{

    public class FirebaseNotification
    {
        [JsonProperty(PropertyName = "un")] public string UserName { get; set; }
        [JsonProperty(PropertyName = "f")] public string Forum { get; set; }
        [JsonProperty(PropertyName = "dn")] public string DisplayName { get; set; }
        [JsonProperty(PropertyName = "m")] public string Message { get; set; }
        [JsonProperty(PropertyName = "t")] public string Type { get; set; }
        [JsonProperty(PropertyName = "l")] public string Link { get; set; }

        [JsonProperty(PropertyName = "b")] public bool Blocked { get; set; }

        public IReadOnlyDictionary<string, string> ToDictionary()
        {
            return new Dictionary<string, string>(){
                {"t", Type},
                {"b", Blocked? "true": "false"},
                { "f", Forum},
                { "un",  UserName},
                { "dn", DisplayName},
                { "m", Message},
                { "l", Link}};
        }
    }
}