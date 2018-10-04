using System;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class OwnComment
    {
        public ObjectId Id { get; set; }

        [BsonElement("rawMessage")] public string RawMessage { get; set; }

        [BsonElement("time")] public DateTime Time { get; set; }
    }
}