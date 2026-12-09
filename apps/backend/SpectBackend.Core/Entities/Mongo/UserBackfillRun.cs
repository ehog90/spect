using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class UserBackfillRun
    {
        public static readonly string[] ValidStatuses =
            { "pending", "counting", "in_progress", "completed", "failed", "cancelled" };

        [BsonElement("snapshotId")] [Required] public string SnapshotId { get; set; }

        [BsonElement("jobId")] [Required] public string JobId { get; set; }

        // One of ValidStatuses.
        [BsonElement("status")] [Required] public string Status { get; set; }

        [BsonElement("createdAt")] public DateTime CreatedAt { get; set; }

        [BsonElement("completedAt")] [BsonIgnoreIfNull] public DateTime? CompletedAt { get; set; }

        [BsonElement("checkHours")] public double CheckHours { get; set; }

        // Null while the run is counting users.
        [BsonElement("totalUsers")] public int? TotalUsers { get; set; }

        [BsonElement("processedUsers")] public int ProcessedUsers { get; set; }

        [BsonElement("updatedUsers")] public int UpdatedUsers { get; set; }

        [BsonElement("failedUsers")] public int FailedUsers { get; set; }

        // Null until the run completes. Computed from createdAt and completedAt, so it is not stored.
        [BsonIgnore]
        public double? RunTimeSec => CompletedAt.HasValue
            ? Math.Round((CompletedAt.Value - CreatedAt).TotalSeconds, 1)
            : null;

        [BsonElement("queryFilters")] [BsonIgnoreIfNull]
        public Dictionary<string, object> QueryFilters { get; set; }

        [BsonElement("error")] [BsonIgnoreIfNull] public string Error { get; set; }

        [BsonElement("updatedAt")] public DateTime UpdatedAt { get; set; }
    }
}
