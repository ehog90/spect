using System;
using System.Collections.Generic;
using System.Linq;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Mongo
{
    [Obsolete]
    public enum ForumStatType
    {
        OVERALL,
        WATCH_RULE
    }

    [BsonIgnoreExtraElements]
    [Obsolete]
    public class ForumStat
    {
        [BsonElement("type")] [BsonRepresentation(BsonType.String)]
        public ForumStatType StatType;

        [JsonIgnore] [BsonElement("ruleId")] [BsonIgnoreIfDefault]
        public ObjectId WatchRuleId;

        public ForumStat(ForumStatType statType, ObjectId watchRuleId, List<ForumStatEntry> forumStatEntries,
            DateTime time)
        {
            StatType = statType;
            WatchRuleId = watchRuleId;
            ForumStatEntries = forumStatEntries;
            Time = time;
        }

        public ForumStat(List<ForumStatEntry> forumStatEntries, DateTime time)
        {
            StatType = ForumStatType.OVERALL;
            ForumStatEntries = forumStatEntries;
            Time = time;
        }

        [BsonElement("entries")] public List<ForumStatEntry> ForumStatEntries { get; set; }

        [BsonElement("time")] public DateTime Time { get; set; }

        public ForumStat FillWithForumsWithNoResult(IEnumerable<WatchedForum> watchedEntitys)
        {
            foreach (var watchedEntity in watchedEntitys)
                if (ForumStatEntries.All(x => x.Forum != watchedEntity.DisqusID))
                    ForumStatEntries.Add(new ForumStatEntry {CommentsCount = 0, Forum = watchedEntity.DisqusID});

            return this;
        }
    }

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


        public StatisticsEntry(StatisticsType statType, ObjectId watchRuleId, Dictionary<string, int> entries,
            DateTime time)
        {
            StatType = statType;
            WatchRuleId = watchRuleId;
            Entries = entries;
            Time = RemoveSecondsAndMilliseconds(time);
        }
        
        public StatisticsEntry(StatisticsType statType, ObjectId watchRuleId, Comment comment)
        {
            StatType = statType;
            WatchRuleId = watchRuleId;
            Time = RemoveSecondsAndMilliseconds(comment.CommentBody.Time);
            Entries = new Dictionary<string, int>();
            Entries.Add(comment.ForumId, 1);
        }

        private DateTime RemoveSecondsAndMilliseconds(DateTime dateTime)
        {
            return new DateTime(
                dateTime.Year, dateTime.Month, dateTime.Day, dateTime.Hour, dateTime.Minute, 0, 0, dateTime.Kind);
        }
    }
}