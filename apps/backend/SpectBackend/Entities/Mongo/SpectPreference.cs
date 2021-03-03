using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class SpectPreference
    {
        public enum PreferenceType {LIVE_DATA, PASTE_LOOKUP}
        
        [BsonElement("key")] 
        [BsonRepresentation(BsonType.String)]  
        public PreferenceType Key { get; set; }
        
        [BsonElement("value")] 
        public string Value { get; set; }

        public bool IsBinaric => "TRUE" == Value || "FALSE" == Value;
    }
}