using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    public enum MatchType
    {
        USER,
        WATCH_RULE
    }

    [BsonIgnoreExtraElements]
    public class MatchInformation
    {
        [BsonElement("matchType")]
        [BsonRepresentation(BsonType.String)]
        public MatchType MatchType { get; set; }

        [BsonIgnoreIfDefault]
        [BsonElement("matches")]
        public ObjectId MatchId { get; set; }
    }
}