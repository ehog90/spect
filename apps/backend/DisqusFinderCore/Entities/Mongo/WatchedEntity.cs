using System;
using System.ComponentModel.DataAnnotations;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    [Obsolete]
    public class WatchedEntity
    {
        [JsonIgnore] [BsonIgnoreIfDefault] public ObjectId Id { get; set; }

        [BsonElement("name")] [Required] public string Name { get; set; }

        [BsonElement("id")] [Required] public string EntityId { get; set; }

        [BsonElement("type")]
        [BsonRepresentation(BsonType.String)]
        [Obsolete]
        public EntityType Type { get; set; }

        [BsonElement("status")]
        [BsonRepresentation(BsonType.String)]
        public EntityStatus Status { get; set; }

        [BsonElement("meta")] public DisqusUser UserMeta { get; set; }
    }
}