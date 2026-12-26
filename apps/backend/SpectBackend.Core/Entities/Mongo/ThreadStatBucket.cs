using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using MongoDB.Bson.Serialization.Attributes;
using SpectBackend.Extensions;

namespace SpectBackend.Entities.Mongo
{
    /// <summary>
    /// Per-thread activity counters for one 10-minute window, embedded in <see cref="SavedThread.Stats"/>
    /// under the key produced by <see cref="KeyFor"/>.
    /// </summary>
    [BsonIgnoreExtraElements]
    public class ThreadStatBucket
    {
        public const int BucketMinutes = 10;
        private const string KeyFormat = "yyyy-MM-dd'T'HH:mm'Z'";

        [BsonElement("c")] public int Comments { get; set; }

        [BsonElement("v")] public int Votes { get; set; }

        /// <summary>Floors <paramref name="time"/> to its UTC bucket start, 10 minutes by default.</summary>
        public static DateTime BucketStart(DateTime time, int minutes = BucketMinutes)
        {
            // Times coming from Mongo or the Kafka JSON are UTC; treat an unspecified kind as UTC too so a
            // local-time interpretation can't shift the bucket.
            var utc = time.Kind == DateTimeKind.Unspecified
                ? DateTime.SpecifyKind(time, DateTimeKind.Utc)
                : time.ToUniversalTime();
            return utc.FloorToMinutes(minutes);
        }

        /// <summary>Map key for the bucket containing <paramref name="time"/>, e.g. <c>2026-11-01T14:10Z</c>.</summary>
        public static string KeyFor(DateTime time)
        {
            return BucketStart(time).ToString(KeyFormat, CultureInfo.InvariantCulture);
        }

        public static DateTime ParseKey(string key)
        {
            return DateTime.ParseExact(key, KeyFormat, CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal);
        }
    }

    /// <summary>Flattened, time-ordered view of a <see cref="ThreadStatBucket"/> for API responses.</summary>
    public record ThreadStatPoint(DateTime Bucket, int Comments, int Votes)
    {
        /// <summary>
        /// A series finer than the stored 10-minute buckets, counted from the comments (by post time) and the
        /// timed votes (by ingestion time). Oldest first, empty buckets omitted.
        /// </summary>
        public static List<ThreadStatPoint> From(IEnumerable<Comment> comments, IEnumerable<TimestampedVote> votes,
            int bucketMinutes, DateTime? from = null)
        {
            var times = comments.Select(c => (Time: c.CommentBody.Time, Comments: 1, Votes: 0))
                .Concat(votes.Select(v => (v.Time, Comments: 0, Votes: 1)));
            return times
                .GroupBy(x => ThreadStatBucket.BucketStart(x.Time, bucketMinutes))
                .Select(g => new ThreadStatPoint(g.Key, g.Sum(x => x.Comments), g.Sum(x => x.Votes)))
                .Where(p => from is null || p.Bucket >= from)
                .OrderBy(p => p.Bucket)
                .ToList();
        }
    }
}
