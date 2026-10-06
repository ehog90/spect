namespace SpectBackend.Processor;

public sealed class KafkaOptions
{
    public const string SectionName = "Kafka";

    public string BootstrapServers { get; set; } = "localhost:9094";
    public string GroupId { get; set; } = "spect-comment-processor";
    public int MaxPollIntervalMs { get; set; } = 30 * 60 * 1000;
    public int SessionTimeoutMs { get; set; } = 45_000;
}
