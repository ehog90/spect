using MongoDB.Bson.Serialization.Attributes;
using RestSharp.Deserializers;

namespace DisqusFinderCore.Entities
{
    [BsonIgnoreExtraElements]
    public class DisqusUser
    {
        [DeserializeAs(Name = "reputation")]
        [BsonElement("reputation")]
        public double Reputation { get; set; }

        [DeserializeAs(Name = "reputationLabel")]
        [BsonElement("reputationLabel")]
        public string ReputationLabel { get; set; }

        public static DisqusUser FromDynamic(dynamic dynamicData)
        {
            return new DisqusUser
                {Reputation = dynamicData["reputation"], ReputationLabel = dynamicData["reputationLabel"]};
        }
    }
}