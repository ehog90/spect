using System;
using System.Collections.Generic;
using System.Linq;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    [Obsolete]
    public class UserStatEntry
    {
        [BsonElement("nameIdPairs")] private IEnumerable<NameIdPair> _nameIdPairs;


        [BsonElement("allRegorings")] public long AllRegorings { get; set; }

        [BsonElement("userId")] public string UserId { get; set; }

        [BsonElement("forums")] public IEnumerable<string> ForumIds { get; set; }

        public IEnumerable<NameIdPair> NameIdPairs => _nameIdPairs.OrderByDescending(x => x.LastSeen).Skip(1);
        public NameIdPair LastNameIdPair => _nameIdPairs.OrderByDescending(x => x.LastSeen).FirstOrDefault();
    }
}