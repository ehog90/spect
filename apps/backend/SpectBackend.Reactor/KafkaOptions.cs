namespace SpectBackend.Reactor;

public sealed class KafkaOptions
{
    public string BootstrapServers { get; set; } = "localhost:9094";

    /// <summary>
    /// Must differ from the comment processor's group so both services receive every comment.
    /// Replicas sharing this group split the topic's partitions between them.
    /// </summary>
    public string GroupId { get; set; } = "spect-comment-reactor";

    public int MaxPollIntervalMs { get; set; } = 10 * 60 * 1000;
    public int SessionTimeoutMs { get; set; } = 45_000;

    /// <summary>Raises the comments topic to at least this many partitions so replicas can share the load. 0 leaves it untouched.</summary>
    public int MinCommentPartitions { get; set; }
}
