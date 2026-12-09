using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class DisqusCredential
    {
        [BsonElement("apiKey")] public string ApiKey { get; set; }
        [BsonElement("at")] public string AccessToken { get; set; }
        [BsonElement("secret")] public string Secret { get; set; }
        [BsonElement("notes")] public string Notes { get; set; }

        public DisqusCredential(string apiKey)
        {
            ApiKey = apiKey;
        }

        public DisqusCredential(string apiKey, string accessToken, string secret)
        {
            ApiKey = apiKey;
            AccessToken = accessToken;
            Secret = secret;
        }

        public DisqusCredential(string apiKey, string accessToken, string secret, string notes)
        {
            ApiKey = apiKey;
            AccessToken = accessToken;
            Secret = secret;
            Notes = notes;
        }

        public DisqusCredential()
        {
        }
    }
}