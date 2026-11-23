using System;
using System.Collections.Generic;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    // The collection has a $jsonSchema validator with additionalProperties: false, so every stored field is listed here
    // and none may be omitted when null (lastUsedAt is required to be present).
    public class SavedSearch
    {
        [BsonId] public ObjectId Id { get; set; }

        [BsonElement("name")] public string Name { get; set; }

        [BsonElement("texts")] public List<string> Texts { get; set; }

        [BsonElement("userIds")] public List<string> UserIds { get; set; }

        [BsonElement("forumIds")] public List<string> ForumIds { get; set; }

        [BsonElement("op")] public string Op { get; set; }

        [BsonElement("queryHash")] public string QueryHash { get; set; }

        [BsonElement("createdAt")]
        [BsonDateTimeOptions(Kind = DateTimeKind.Utc)]
        public DateTime CreatedAt { get; set; }

        [BsonElement("lastUsedAt")]
        [BsonDateTimeOptions(Kind = DateTimeKind.Utc)]
        public DateTime? LastUsedAt { get; set; }

        [BsonElement("useCount")] public int UseCount { get; set; }
    }
}
