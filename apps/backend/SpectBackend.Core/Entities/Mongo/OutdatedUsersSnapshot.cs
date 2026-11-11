using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class OutdatedUsersSnapshot
    {
        public static readonly string[] ValidStatuses = { "pending", "in_progress", "completed", "failed" };

        [BsonElement("snapshotId")] [Required] public string SnapshotId { get; set; }

        [BsonElement("jobId")] [Required] public string JobId { get; set; }

        // One of ValidStatuses.
        [BsonElement("status")] [Required] public string Status { get; set; }

        [BsonElement("createdAt")] public DateTime CreatedAt { get; set; }

        [BsonElement("completedAt")] [BsonIgnoreIfNull] public DateTime? CompletedAt { get; set; }

        [BsonElement("checkHours")] public double CheckHours { get; set; }

        [BsonElement("totalUsers")] public int TotalUsers { get; set; }

        [BsonElement("processedUsers")] public int ProcessedUsers { get; set; }

        [BsonElement("queryFilters")] [BsonIgnoreIfNull]
        public Dictionary<string, object> QueryFilters { get; set; }

        [BsonElement("error")] [BsonIgnoreIfNull] public string Error { get; set; }

        [BsonElement("updatedAt")] public DateTime UpdatedAt { get; set; }
    }
}
