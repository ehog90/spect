using System;
using System.Collections.Generic;
using System.Linq;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class RecentActiveEntry
    {
        [BsonElement("userId")] public string UserId { get; set; }
        
        [BsonElement("lastComment")] public DateTime LastComment { get; set; }
        
        [BsonElement("comments")] public IEnumerable<Comment> Comments { get; set; }
        
        [BsonElement("knownAs")] 
        [JsonIgnore]
        public IEnumerable<AuthorBody> KnownAs { get; set; }

        public AuthorBody LastKnownAs => KnownAs.FirstOrDefault();
    }
}