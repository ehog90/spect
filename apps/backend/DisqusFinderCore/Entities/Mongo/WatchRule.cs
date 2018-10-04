using System.Collections.Generic;
using DisqusFinderCore.Extensions;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class WatchRule
    {
        public WatchRule(string name, IEnumerable<string> matchRules, IEnumerable<string> ignoreRules)
        {
            Name = name;
            Slug = name.ToSlug();
            MatchRules = matchRules;
            IgnoreRules = ignoreRules;
        }

        [JsonIgnore] [BsonIgnoreIfDefault] public ObjectId Id { get; set; }

        [BsonElement("name")] public string Name { get; set; }

        [BsonElement("slug")] public string Slug { get; set; }

        [BsonElement("saveComments")] public bool SaveComments { get; set; }

        [BsonElement("matchRules")] public IEnumerable<string> MatchRules { get; set; }

        [BsonElement("ignoreRules")] public IEnumerable<string> IgnoreRules { get; set; }
    }
}