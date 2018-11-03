using System;
using System.Collections.Generic;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class Reputation
    {
        [BsonElement("r")] public double Value { get; set; }
        [BsonElement("d")] public DateTime At { get; set; }
        [BsonElement("l")] public string Label { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class Names
    {
        [BsonElement("d")] public string DisplayName { get; set; }
        [BsonElement("u")] public string UserName { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class ForumStats
    {
        [BsonElement("f")] public string ForumName { get; set; }
        [BsonElement("c")] public long Count { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class UserActivityByForum : Names
    {
        [BsonElement("c")] public int Count { get; set; }
        [BsonElement("la")] public DateTime LastActivity { get; set; }
    }

    public abstract class UserBase
    {
        [BsonElement("userId")] public string UserID { get; set; }
        [BsonElement("watched")] public bool Watched { get; set; }
        [BsonElement("blocked")] public bool Blocked { get; set; }
        [BsonElement("names")] public Names LastKnownNames { get; set; }
        [BsonElement("labels")] public IEnumerable<string> Labels { get; set; }

        [BsonElement("status")]
        [BsonRepresentation(BsonType.String)]
        public EntityStatus Status { get; set; }

        [BsonElement("updated")] public DateTime Updated { get; set; }
        [BsonElement("rep")] public Reputation Reputation { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class UserMongo : UserBase
    {
        [BsonElement("abf")]
        public Dictionary<string, Dictionary<string, UserActivityByForum>> ActivityByForum { get; set; }

        [BsonElement("hs")] public Dictionary<long, Dictionary<string, ForumStats>> HourlyStatistics { get; set; }
        [BsonElement("rh")] public IEnumerable<Reputation> ReputationHistory { get; set; }
    }
}