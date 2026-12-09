using SpectBackend.ContainerMonitor.Models;

namespace SpectBackend.ContainerMonitor;

public class DockerMetricsWorker : BackgroundService
{
    private readonly DockerProxyClient _docker;
    private readonly ContainerMetricsRepository _repo;
    private readonly ContainerMetricsKafkaProducer _kafka;
    private readonly WorkerHealthState _health;
    private readonly ILogger<DockerMetricsWorker> _logger;
    private readonly TimeSpan _interval;

    public DockerMetricsWorker(
        DockerProxyClient docker,
        ContainerMetricsRepository repo,
        ContainerMetricsKafkaProducer kafka,
        WorkerHealthState health,
        ILogger<DockerMetricsWorker> logger)
    {
        _docker = docker;
        _repo = repo;
        _kafka = kafka;
        _health = health;
        _logger = logger;

        var intervalSeconds = int.TryParse(
            Environment.GetEnvironmentVariable("COLLECTION_INTERVAL_SECONDS"), out var s) && s >= 5 ? s : 30;
        _interval = TimeSpan.FromSeconds(intervalSeconds);
        _logger.LogInformation("Collection interval: {Interval}s", intervalSeconds);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _health.SetReady();
        while (!stoppingToken.IsCancellationRequested)
        {
            await Task.Delay(_interval, stoppingToken);
            await CollectAndPublishAsync(stoppingToken);
        }
    }

    private async Task CollectAndPublishAsync(CancellationToken ct)
    {
        try
        {
            var containers = await _docker.GetRunningContainersAsync(ct);
            if (containers.Count == 0)
            {
                _logger.LogDebug("No running containers found");
                return;
            }

            var collectedAt = DateTime.UtcNow;
            var metrics = new List<ContainerMetric>(containers.Count);

            foreach (var container in containers)
            {
                var stats = await _docker.GetContainerStatsAsync(container.Id, ct);
                if (stats == null) continue;
                metrics.Add(BuildMetric(container, stats, collectedAt));
            }

            if (metrics.Count == 0) return;

            await _repo.SaveMetricsBatchAsync(metrics, ct);

            foreach (var metric in metrics)
                await _kafka.PublishAsync(metric);

            _logger.LogInformation("Collected and published metrics for {Count}/{Total} containers",
                metrics.Count, containers.Count);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogError(ex, "Error during metrics collection cycle");
        }
    }

    private static ContainerMetric BuildMetric(ContainerInfo info, ContainerStats stats, DateTime collectedAt)
    {
        // CPU %: ratio of container's CPU delta to the host's total CPU delta, scaled by core count.
        var cpuDelta = stats.CpuStats.CpuUsage.TotalUsage - stats.PrecpuStats.CpuUsage.TotalUsage;
        var systemDelta = stats.CpuStats.SystemCpuUsage - stats.PrecpuStats.SystemCpuUsage;
        var numCpus = stats.CpuStats.OnlineCpus > 0 ? stats.CpuStats.OnlineCpus : 1;
        var cpuPercent = systemDelta > 0 ? (double)cpuDelta / systemDelta * numCpus * 100.0 : 0;

        // Working-set memory: subtract page cache (cgroup v2 uses "inactive_file", cgroup v1 uses "cache").
        long pageCache = 0;
        if (stats.MemoryStats.Stats is { } memStats)
        {
            if (!memStats.TryGetValue("inactive_file", out pageCache))
                memStats.TryGetValue("cache", out pageCache);
        }
        var memUsage = Math.Max(0, stats.MemoryStats.Usage - pageCache);
        var memLimit = stats.MemoryStats.Limit;
        var memPercent = memLimit > 0 ? (double)memUsage / memLimit * 100.0 : 0;

        // Network: sum across all interfaces
        var rxBytes = stats.Networks?.Values.Sum(n => n.RxBytes) ?? 0;
        var txBytes = stats.Networks?.Values.Sum(n => n.TxBytes) ?? 0;

        // Block I/O
        var entries = stats.BlkioStats?.IoServiceBytesRecursive;
        var blockRead = entries?.Where(e => e.Op == "Read").Sum(e => e.Value) ?? 0;
        var blockWrite = entries?.Where(e => e.Op == "Write").Sum(e => e.Value) ?? 0;

        var containerName = info.Names.FirstOrDefault()?.TrimStart('/') ?? info.Id[..12];
        info.Labels.TryGetValue("com.docker.compose.service", out var serviceName);
        info.Labels.TryGetValue("com.docker.compose.container-number", out var replicaStr);
        int.TryParse(replicaStr, out var replicaIndex);

        return new ContainerMetric
        {
            ContainerId = info.Id[..12],
            ContainerName = containerName,
            ServiceName = serviceName ?? containerName,
            ReplicaIndex = replicaIndex > 0 ? replicaIndex : 1,
            CollectedAt = collectedAt,
            CollectorHost = Environment.MachineName,
            CpuUsagePercent = Math.Round(cpuPercent, 2),
            MemoryUsageBytes = memUsage,
            MemoryLimitBytes = memLimit,
            MemoryUsagePercent = Math.Round(memPercent, 2),
            NetworkRxBytes = rxBytes,
            NetworkTxBytes = txBytes,
            BlockReadBytes = blockRead,
            BlockWriteBytes = blockWrite
        };
    }
}
