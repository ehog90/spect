using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class BlockedUser
    {
        [BsonElement("userId")] 
        public string UserId { get; set; }
    }
}