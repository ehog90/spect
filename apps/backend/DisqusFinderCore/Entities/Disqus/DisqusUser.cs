using System;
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


        public static DisqusUser FromDynamic(dynamic dynamicData)
        {
            return new DisqusUser
            {
                Reputation = dynamicData["reputation"],
                ReputationLabel = dynamicData["reputationLabel"],
                UserName = dynamicData["username"],
                DisplayName = dynamicData["name"],
                About = dynamicData["about"],
                JoinDate = DateTime.Parse(dynamicData["joinedAt"]),
                PostNumber = dynamicData["numPosts"],
                LikesNumber = dynamicData["numLikesReceived"],
                Id = dynamicData["id"]
            };
        }
    }
}