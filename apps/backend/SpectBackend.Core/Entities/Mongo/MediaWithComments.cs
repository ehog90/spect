#nullable enable
using System;
using System.Collections.Generic;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class MediaWithComments
    {
        [BsonElement("name")] public string Name { get; set; }
        
        [BsonElement("p")] public string Path { get; set; }
        
        [BsonElement("cks")] public string? Checksum { get; set; }
        
        [BsonElement("v")] public float? Version { get; set; }

        [BsonElement("lf")] public string LastForum { get; set; }

        [BsonElement("mediaInfo")] public LegacyMedia? MediaInfo { get; set; }

        [BsonElement("lt")] public DateTime LastTime { get; set; }

        [BsonElement("ext")] public string Extension { get; set; }

        [BsonElement("anim")] public bool IsAnimated { get; set; }

        [BsonElement("author")] public AuthorBody Author { get; set; }

        [BsonElement("size")] public long Size { get; set; }

        [BsonElement("comments")] public IEnumerable<Comment> Comments { get; set; }

        [BsonElement("up")] public IEnumerable<string> UsersPostedThis { get; set; }
    }
}