using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.ContainerMonitor.Models;

public class ContainerMetric
{
    [BsonId]
    public ObjectId Id { get; set; }

    [BsonElement("containerId")]
    public string ContainerId { get; set; } = "";

    [BsonElement("containerName")]
    public string ContainerName { get; set; } = "";

    // Value of the com.docker.compose.service label; falls back to container name
    [BsonElement("serviceName")]
    public string ServiceName { get; set; } = "";

    // 1-based replica index from the com.docker.compose.container-number label; 1 when absent
    [BsonElement("replicaIndex")]
    public int ReplicaIndex { get; set; } = 1;

    [BsonElement("collectedAt")]
    [BsonDateTimeOptions(Kind = DateTimeKind.Utc)]
    public DateTime CollectedAt { get; set; }

    // Hostname of the collector replica that wrote this document
    [BsonElement("collectorHost")]
    public string CollectorHost { get; set; } = "";

    [BsonElement("cpuPercent")]
    public double CpuUsagePercent { get; set; }

    [BsonElement("memUsageBytes")]
    public long MemoryUsageBytes { get; set; }

    [BsonElement("memLimitBytes")]
    public long MemoryLimitBytes { get; set; }

    [BsonElement("memPercent")]
    public double MemoryUsagePercent { get; set; }

    [BsonElement("netRxBytes")]
    public long NetworkRxBytes { get; set; }

    [BsonElement("netTxBytes")]
    public long NetworkTxBytes { get; set; }

    [BsonElement("blkReadBytes")]
    public long BlockReadBytes { get; set; }

    [BsonElement("blkWriteBytes")]
    public long BlockWriteBytes { get; set; }
}
