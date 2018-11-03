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
    public class UserActivityByForum : Names
    {
        [BsonElement("c")] public int Count { get; set; }
        [BsonElement("la")] public DateTime LastActivity { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class User
    {
        [BsonElement("userId")] public string UserID { get; set; }
        [BsonElement("watched")] public bool Watched { get; set; }
        [BsonElement("names")] public Names Names { get; set; }

        [BsonElement("status")]
        [BsonRepresentation(BsonType.String)]
        public EntityStatus Status { get; set; }

        [BsonElement("updated")] public DateTime Updated { get; set; }
        [BsonElement("abf")] public Dictionary<string, UserActivityByForum> ActivityByForum { get; set; }
        [BsonElement("rep")] public Reputation Reputation { get; set; }
        [BsonElement("rh")] public IEnumerable<Reputation> ReputationHistory { get; set; }
    }
}