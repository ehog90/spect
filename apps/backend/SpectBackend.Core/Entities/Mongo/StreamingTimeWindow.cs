using System;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    /// <summary>A UTC interval in which comment-broker streamed a thread live.</summary>
    [BsonIgnoreExtraElements]
    public class StreamingTimeWindow
    {
        [BsonElement("f")] public DateTime From { get; set; }

        [BsonElement("t")] public DateTime To { get; set; }
    }
}
