using System.Text.Json;
using Confluent.Kafka;
using SpectBackend.ContainerMonitor.Models;

namespace SpectBackend.ContainerMonitor;

public sealed class ContainerMetricsKafkaProducer : IDisposable
{
    private readonly IProducer<string, string> _producer;
    private readonly string _topic;
    private readonly ILogger<ContainerMetricsKafkaProducer> _logger;

    public ContainerMetricsKafkaProducer(ILogger<ContainerMetricsKafkaProducer> logger)
    {
        _logger = logger;
        var bootstrapServers = Environment.GetEnvironmentVariable("KAFKA_BOOTSTRAP_SERVERS") ?? "localhost:9092";
        _topic = Environment.GetEnvironmentVariable("KAFKA_METRICS_TOPIC") ?? "spect-container-metrics";
        _producer = new ProducerBuilder<string, string>(new ProducerConfig
        {
            BootstrapServers = bootstrapServers
        }).Build();
        _logger.LogInformation("Kafka producer ready, topic={Topic}, brokers={Brokers}", _topic, bootstrapServers);
    }

    /// <summary>
    /// Publishes a metric event. The message key is "{serviceName}/{replicaNumber}" so all
    /// metrics for the same service replica land on the same partition, enabling ordered
    /// consumption and simple offset-based deduplication by consumers.
    /// </summary>
    public async Task PublishAsync(ContainerMetric metric)
    {
        try
        {
            var key = $"{metric.ServiceName}/{metric.ReplicaIndex}";
            var value = JsonSerializer.Serialize(metric, _serializerOptions);
            await _producer.ProduceAsync(_topic, new Message<string, string> { Key = key, Value = value });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to publish metric for container {ContainerId}", metric.ContainerId);
        }
    }

    private static readonly JsonSerializerOptions _serializerOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    public void Dispose() => _producer.Dispose();
}
