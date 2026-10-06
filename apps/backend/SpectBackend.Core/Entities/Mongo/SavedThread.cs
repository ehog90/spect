using System;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class SavedThread
    {
        [BsonElement("tId")] public string ThreadId { get; set; }

        [BsonElement("cT")] public string CleanTitle { get; set; }

        [BsonElement("ti")] public string Title { get; set; }

        [BsonElement("sL")] public string SignedLink { get; set; }

        [BsonElement("me")] public string Message { get; set; }

        [BsonElement("l")] public string Link { get; set; }

        [BsonElement("t")] public DateTime Created { get; set; }

        [BsonElement("s")] public string Slug { get; set; }

        [BsonElement("f")] public string ForumId { get; set; }

        [BsonElement("lp")] public DateTime LastPush { get; set; }

        [BsonElement("cc")] public int CommentCount { get; set; }

        public ThreadBody ToSavedThreadBody()
        {
            return new ThreadBody {Created = Created, Link = Link, Name = CleanTitle, Slug = Slug, ThreadId = ThreadId};
        }
    }
}