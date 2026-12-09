using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Serialization;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class UserBenchmark
    {
        [BsonElement("d")] public DateTime At { get; set; }
        [BsonElement("r")] public double? Reputation { get; set; }
        [BsonElement("l")] public string Label { get; set; }
        [BsonElement("lc")] public double? Likes { get; set; }
        [BsonElement("pc")] public double? Posts { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class UserBlock
    {
        [BsonElement("type")]
        [BsonRepresentation(BsonType.String)]
        public UserBlockType Type { get; set; }

        [BsonElement("since")] public DateTime Since { get; set; }

        /// <summary>Expiry of the block; <c>null</c> for an indefinite (MEGA) block.</summary>
        [BsonElement("until")] public DateTime? Until { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class Names
    {
        [BsonElement("d")] public string DisplayName { get; set; }
        [BsonElement("u")] public string UserName { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class UserActivityByForum : Names
    {
        [BsonElement("c")] public int Count { get; set; }
        [BsonElement("la")] public DateTime LastActivity { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class MinimalUserData
    {
        [BsonElement("userId")] public string UserId { get; set; }
        [BsonElement("names")] public Names LastKnownNames { get; set; }
        [BsonElement("kw")] public List<string> Keywords { get; set; }

        [BsonElement("status")]
        [BsonRepresentation(BsonType.String)]
        public EntityStatus Status { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class UserData : MinimalUserData
    {
        [BsonElement("blocked")] public bool Blocked { get; set; }

        /// <summary>Active tiered Disqus block, or <c>null</c> when the user is not blocked.</summary>
        [BsonElement("disqusBlocked")]
        [BsonIgnoreIfNull]
        public UserBlock DisqusBlocked { get; set; }

        [BsonElement("li")]
        [BsonIgnoreIfNull]
        public double? Li { get; set; }

        [BsonElement("flagbot")] public bool Flagbot { get; set; }
        [BsonElement("label")] public string Label { get; set; }
        [BsonElement("cn")] public string CustomName { get; set; }

        /// <summary>Other names the user goes by. Optional: absent from most users, and then left out of the response.</summary>
        [BsonElement("otherNames")]
        [BsonIgnoreIfNull]
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public List<string> OtherNames { get; set; }
        [BsonElement("about")] public string About { get; set; }
        [BsonElement("joinDate")] public DateTime JoinDate { get; set; }
        [BsonElement("lastSeen")] public DateTime LastSeen { get; set; }
        [BsonElement("updated")] public DateTime Updated { get; set; }
        [BsonElement("bm")] public UserBenchmark Benchmark { get; set; }
        
    }

    [BsonIgnoreExtraElements]
    public class UserForumAcivity
    {
        [BsonElement("userId")] public string UserId { get; set; }

        [BsonElement("abf")]
        private Dictionary<string, Dictionary<string, UserActivityByForum>> ActivityByForum { get; set; }

        public IEnumerable<string> MostCommonForums => ActivityByForum.ToList()
            .OrderByDescending(x => x.Value.Aggregate(0, ((count, pair) => count + pair.Value.Count)))
            .Select(x => x.Key);
    }

    [BsonIgnoreExtraElements]
    public class FullUserData : UserData
    {
        [BsonElement("abf")]
        public Dictionary<string, Dictionary<string, UserActivityByForum>> ActivityByForum { get; set; }

        [BsonElement("hs")] public Dictionary<long, Dictionary<string, int>> HourlyStatistics { get; set; }
        [BsonElement("bh")] public List<UserBenchmark> BenchmarkHistory { get; set; }
    }
}