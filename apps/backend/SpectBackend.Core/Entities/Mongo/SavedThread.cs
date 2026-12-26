using System;
using System.Collections.Generic;
using System.Linq;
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

        /// <summary>
        /// When the thread was streamed live, written only by comment-broker. Never store it as null: the
        /// broker's $push needs the field to be an array or missing.
        /// </summary>
        [BsonElement("sw")]
        [BsonIgnoreIfNull]
        [System.Text.Json.Serialization.JsonIgnore(
            Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
        public List<StreamingTimeWindow> StreamingTimeWindows { get; set; }

        /// <summary>
        /// Activity per 10-minute window, keyed by <see cref="ThreadStatBucket.KeyFor"/>. Written with $inc from
        /// the processor; excluded from list/search queries and exposed via the thread stats endpoint.
        /// </summary>
        [BsonElement("st")]
        [BsonIgnoreIfNull]
        [System.Text.Json.Serialization.JsonIgnore]
        public Dictionary<string, ThreadStatBucket> Stats { get; set; }

        /// <summary>
        /// Distinct trigrams of the lowercased title and slug, used as a multikey index prefilter for search.
        /// Derived from <see cref="CleanTitle"/> and <see cref="Slug"/>; maintained by the DAO.
        /// </summary>
        [BsonElement("sk")]
        [BsonIgnoreIfNull]
        [System.Text.Json.Serialization.JsonIgnore]
        public List<string> SearchKeys { get; set; }

        public List<ThreadStatPoint> GetStatPoints(DateTime? from = null)
        {
            if (Stats is null) return new List<ThreadStatPoint>();
            return Stats
                .Select(kv => new ThreadStatPoint(ThreadStatBucket.ParseKey(kv.Key), kv.Value.Comments, kv.Value.Votes))
                .Where(p => from is null || p.Bucket >= from)
                .OrderBy(p => p.Bucket)
                .ToList();
        }

        public ThreadBody ToSavedThreadBody()
        {
            return new ThreadBody {Created = Created, Link = Link, Name = CleanTitle, Slug = Slug, ThreadId = ThreadId};
        }
    }
}