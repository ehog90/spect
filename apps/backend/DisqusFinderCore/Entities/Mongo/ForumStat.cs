using System;
using System.Collections.Generic;
using System.Linq;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Mongo
{
    public enum ForumStatType
    {
        OVERALL,
        WATCH_RULE
    }

    [BsonIgnoreExtraElements]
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
}