using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class SpectPreference
    {
        [BsonElement("key")] 
        public string Key { get; set; }
        
        [BsonElement("value")] 
        public string Value { get; set; }
    }
}