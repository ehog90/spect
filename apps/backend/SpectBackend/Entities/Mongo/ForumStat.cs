using System;
using System.Collections.Generic;
using System.Linq;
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
        public StatisticsType StatType { get; }

        [JsonIgnore]
        [BsonElement("ruleId")]
        [BsonIgnoreIfDefault]
        public ObjectId WatchRuleId { get; }

        [BsonElement("entries")] public Dictionary<string, int> Entries { get; }

        [BsonElement("time")] public DateTime Time { get; }
        
        
        public StatisticsEntry(StatisticsType statType, ObjectId watchRuleId, Comment comment)
        {
            StatType = statType;
            WatchRuleId = watchRuleId;
            Time = comment.CommentBody.Time.RemoveSecondsAndMilliseconds();
            Entries = new Dictionary<string, int> {{comment.ForumId, 1}};
        }
    }
}