using System.Collections.Generic;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Firebase
{
    public class FirebaseMessage<T>
    {
        [JsonProperty(PropertyName = "time_to_live")]
        public int TimeToLive;

        [JsonProperty(PropertyName = "registration_ids")]
        public IEnumerable<string> RegistrationIds { get; set; }

        [JsonProperty(PropertyName = "data")] public T Data { get; set; }
    }

    public class FirebasePair
    {
        [JsonProperty(PropertyName = "users")] public IEnumerable<string> Users { get; set; }

        [JsonProperty(PropertyName = "forum")] public string Forum { get; set; }
    }
    
    public class FirebaseNotification
    {
        [JsonProperty(PropertyName = "un")] public string UserName { get; set; }
        [JsonProperty(PropertyName = "f")] public string Forum { get; set; }
        [JsonProperty(PropertyName = "dn")] public string DisplayName { get; set; }
        [JsonProperty(PropertyName = "m")] public string Message { get; set; }
        [JsonProperty(PropertyName = "t")] public string Type { get; set; }
        [JsonProperty(PropertyName = "l")] public string Link { get; set; }
        
        [JsonProperty(PropertyName = "b")] public bool Blocked { get; set; }
    }
}