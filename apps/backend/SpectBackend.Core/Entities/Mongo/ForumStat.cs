using System;
using System.Collections.Generic;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;
using SpectBackend.Extensions;

namespace SpectBackend.Entities.Mongo
{
    public enum StatisticsType
    {
        OVERALL,
        WATCH_RULE
    }

    [BsonIgnoreExtraElements]
    public class StatisticsEntry
    {
        [BsonElement("type")]
        [BsonRepresentation(BsonType.String)]
        public StatisticsType StatType { get; set; }

        [JsonIgnore]
        [BsonElement("ruleId")]
        [BsonIgnoreIfDefault]
        public ObjectId WatchRuleId { get; set; }

        [BsonElement("entries")] public Dictionary<string, int> Entries { get; set; }

        [BsonElement("time")] public DateTime Time { get; set; }
        
        
        public StatisticsEntry(StatisticsType statType, ObjectId watchRuleId, Comment comment)
        {
            StatType = statType;
            WatchRuleId = watchRuleId;
            Time = comment.CommentBody.Time.RemoveSecondsAndMilliseconds();
            Entries = new Dictionary<string, int> {{comment.ForumId, 1}};
        }
    }
}