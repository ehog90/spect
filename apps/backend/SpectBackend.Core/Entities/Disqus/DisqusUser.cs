using System;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Disqus
{
    [BsonIgnoreExtraElements]
    public class DisqusUser
    {
        [BsonElement("reputation")] public double Reputation { get; set; }

        [BsonElement("reputationLabel")] public string ReputationLabel { get; set; }

        [BsonIgnore] public long PostNumber { get; set; }

        [BsonIgnore] public long LikesNumber { get; set; }

        [BsonIgnore] public string DisplayName { get; set; }

        [BsonIgnore] public string UserName { get; set; }

        [BsonIgnore] public string About { get; set; }

        [BsonIgnore] public DateTime JoinDate { get; set; }

        [BsonIgnore] public string Id { get; set; }
    }
}