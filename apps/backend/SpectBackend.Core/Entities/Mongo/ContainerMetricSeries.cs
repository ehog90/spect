using System;
using System.Collections.Generic;

namespace SpectBackend.Entities.Mongo
{
    /// <summary>One (possibly down-sampled) container metric sample. Counters are cumulative since container start.</summary>
    public record ContainerMetricPoint(
        DateTime Time,
        double CpuUsagePercent,
        long MemoryUsageBytes,
        long MemoryLimitBytes,
        double MemoryUsagePercent,
        long NetworkRxBytes,
        long NetworkTxBytes,
        long BlockReadBytes,
        long BlockWriteBytes);

    /// <summary>Time-ordered metric history of one service replica.</summary>
    public record ContainerReplicaSeries(int ReplicaIndex, string ContainerName, IReadOnlyList<ContainerMetricPoint> Points);

    /// <summary>All replicas of one Compose service.</summary>
    public record ContainerServiceMetrics(string ServiceName, IReadOnlyList<ContainerReplicaSeries> Replicas);

    /// <summary>Container metric history response.</summary>
    public record ContainerMetricsHistory(
        DateTime From,
        DateTime To,
        int ResolutionSeconds,
        IReadOnlyList<ContainerServiceMetrics> Services);
}
