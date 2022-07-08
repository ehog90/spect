using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class CommentWithMatch : Comment
    {
        [BsonElement("matchInfo")] public MatchInformation MatchInformation { get; set; }
    }
}