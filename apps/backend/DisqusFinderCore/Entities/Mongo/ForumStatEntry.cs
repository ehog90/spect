using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class ForumStatEntry
    {
        [BsonElement("c")] public int CommentsCount { get; set; }

        [BsonElement("f")] public string Forum { get; set; }
    }
}