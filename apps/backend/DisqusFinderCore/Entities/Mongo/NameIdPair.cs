using System;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    [Obsolete]
    public class NameIdPair
    {
        [BsonElement("displayName")] public string DisplayName { get; set; }

        [BsonElement("userName")] public string UserName { get; set; }

        [BsonElement("lastSeen")] public DateTime LastSeen { get; set; }
    }
}