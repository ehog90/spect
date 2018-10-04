using System;
using System.ComponentModel.DataAnnotations;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class FirebaseRegistration
    {
        [BsonElement("regId")]
        [JsonProperty(PropertyName = "regId")]
        
        [Required(ErrorMessage = "{0} is required")]
        public string RegistrationId { get; set; }

        [BsonElement("lastSeen")]
        [JsonProperty(PropertyName = "lastSeen")]
        public DateTime LastSeen { get; set; }

        [BsonElement("props")]
        [JsonProperty(PropertyName = "props")]
        [Required(ErrorMessage = "{0} is required")]
        public FirebaseProperties Properties { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class FirebaseProperties
    {
        [BsonElement("notifRegoring")]
        [JsonProperty(PropertyName = "notifRegoring")]
        [Required(ErrorMessage = "{0} is required")]
        public bool NotifyRegoring { get; set; }

        [BsonElement("notifPastes")]
        [JsonProperty(PropertyName = "notifPastes")]
        [Required(ErrorMessage = "{0} is required")]
        public bool NotifyPastes { get; set; }
    }

    public class FirebaseCheckResponse
    {
        public bool Exists { get; set; }
        public DateTime? LastTouch { get; set; }
    }
}