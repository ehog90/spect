using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class ForumStatEntry
    {
        [BsonElement("c")] public int CommentsCount { get; set; }

        [BsonElement("f")] public string Forum { get; set; }
    }
}