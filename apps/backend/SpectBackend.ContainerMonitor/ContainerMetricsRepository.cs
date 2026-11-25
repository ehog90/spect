using MongoDB.Driver;
using SpectBackend.ContainerMonitor.Models;

namespace SpectBackend.ContainerMonitor;

public class ContainerMetricsRepository
{
    private readonly IMongoCollection<ContainerMetric> _metrics;

    public ContainerMetricsRepository(IMongoDatabase database)
    {
        _metrics = database.GetCollection<ContainerMetric>("container_metrics");

        // Most queries are time-range scans; a descending collectedAt index covers them and
        // also makes newest-first queries free. Descending serviceName gives a secondary axis
        // for per-service filtering within a time window.
        _metrics.Indexes.CreateOne(new CreateIndexModel<ContainerMetric>(
            Builders<ContainerMetric>.IndexKeys.Descending(x => x.CollectedAt)));

        _metrics.Indexes.CreateOne(new CreateIndexModel<ContainerMetric>(
            Builders<ContainerMetric>.IndexKeys
                .Ascending(x => x.ServiceName)
                .Descending(x => x.CollectedAt)));
    }

    public async Task SaveMetricsBatchAsync(IEnumerable<ContainerMetric> metrics, CancellationToken ct)
    {
        await _metrics.InsertManyAsync(metrics, cancellationToken: ct);
    }
}
