using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class TrollInformation
    {
        [BsonId] public string UserId { get; set; }

        [BsonElement("upvotes")] public int Upvotes { get; set; }

        [BsonElement("downvotes")] public int Downvotes { get; set; }

        [BsonElement("allVotes")] public int AllVotes { get; set; }

        [BsonElement("voteRatio")] public double VoteRatio { get; set; }
    }
}