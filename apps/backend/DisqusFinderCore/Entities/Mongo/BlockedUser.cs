using System;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    [Obsolete]
    public class BlockedUser
    {
        [BsonElement("userId")] 
        public string UserId { get; set; }
    }
}