using System;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class FirebaseRegistration
    {
        [BsonElement("regId")] public string RegistrationId { get; set; }

        [BsonElement("lastSeen")] public DateTime LastSeen { get; set; }

        [BsonElement("props")] public FirebaseProperties Properties { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class FirebaseProperties
    {
        [BsonElement("notifRegoring")] public bool NotifyRegoring { get; set; }

        [BsonElement("notifPastes")] public bool NotifyPastes { get; set; }
    }

    public class FirebaseCheckResponse
    {
        public bool Exists { get; set; }
        public DateTime? LastTouch { get; set; }
    }
}