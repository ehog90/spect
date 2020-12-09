using System;
using DisqusFinderCore.Entities.Mongo;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities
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

        public static DisqusUser FromDetailed(DisqusDetailedUser detailedUser)
        {
            return new DisqusUser
            {
                Reputation = detailedUser.Reputation,
                ReputationLabel = detailedUser.ReputationLabel,
                UserName = detailedUser.Username,
                DisplayName = detailedUser.Name,
                About = detailedUser.About,
                JoinDate = detailedUser.JoinedAt,
                PostNumber = detailedUser.NumPosts,
                LikesNumber = detailedUser.NumLikesReceived,
                Id = detailedUser.Id,
            };
        }
    }
}