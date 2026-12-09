using System;
using System.Globalization;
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

        /// <summary>Floors <paramref name="time"/> to its UTC 10-minute bucket start.</summary>
        public static DateTime BucketStart(DateTime time)
        {
            // Times coming from Mongo or the Kafka JSON are UTC; treat an unspecified kind as UTC too so a
            // local-time interpretation can't shift the bucket.
            var utc = time.Kind == DateTimeKind.Unspecified
                ? DateTime.SpecifyKind(time, DateTimeKind.Utc)
                : time.ToUniversalTime();
            return utc.FloorToMinutes(BucketMinutes);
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
    public record ThreadStatPoint(DateTime Bucket, int Comments, int Votes);
}
