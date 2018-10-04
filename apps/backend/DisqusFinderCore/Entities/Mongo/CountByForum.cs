using System.Collections.Generic;
using System.Linq;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    public class CountByForum
    {
        public CountByForum(IEnumerable<CountByForumEntry> byForum)
        {
            var countByForumEntries = byForum as CountByForumEntry[] ?? byForum.ToArray();
            ByForum = countByForumEntries;
            AllCount = countByForumEntries.Sum(x => x.Count);
        }

        public long AllCount { get; }
        public IEnumerable<CountByForumEntry> ByForum { get; }
    }

    [BsonIgnoreExtraElements]
    public class CountByForumEntry
    {
        [BsonElement("count")] public long Count { get; set; }
        [BsonElement("forum")] public string Forum { get; set; }
    }
}