using System;
using System.Collections.Generic;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class SavedVote
    {
        [BsonElement("cId")] public string CommentDisqusId { get; set; }
        
        [BsonElement("uId")] public string UserDisqusId { get; set; }

        [BsonElement("v")] public Dictionary<string, SavedVoteEntry> Votes { get; set; }
    }

    public class SavedVoteEntry
    {

        [BsonElement("t")] public DateTime Time { get; set; }

        [BsonElement("v")] public int Vote { get; set; }
    }
}