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

    public class FirebaseNotification
    {
        [JsonProperty(PropertyName = "pairs")] public IEnumerable<FirebasePair> Pairs { get; set; }

        [JsonProperty(PropertyName = "type")] public string Type { get; set; }
    }

    public class FirebasePair
    {
        [JsonProperty(PropertyName = "users")] public IEnumerable<string> Users { get; set; }

        [JsonProperty(PropertyName = "forum")] public string Forum { get; set; }
    }
}