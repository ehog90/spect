using System.Diagnostics;
using System.Text.Json;
using Confluent.Kafka;
using Confluent.Kafka.Admin;
using Microsoft.Extensions.Options;
using SpectBackend.Entities.Mongo;
using SpectBackend.Services;

namespace SpectBackend.Reactor;

/// <summary>
/// Consumes the "comments" topic, which the comment processor publishes once a comment is saved and enriched,
/// and runs <see cref="CommentReactor"/> for each one. Replicas share <see cref="KafkaOptions.GroupId"/>, so
/// Kafka spreads the topic's partitions across them.
/// </summary>
public sealed class CommentReactionWorker(
    IOptions<KafkaOptions> options,
    CommentReactor reactor,
    ReferenceDataCache referenceData,
    WorkerHealthState health,
    ILogger<CommentReactionWorker> logger) : BackgroundService
{
    private const string CommentsTopic = "comments";

    private readonly KafkaOptions _options = options.Value;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Yield();
        await EnsureTopicAsync();
        await referenceData.InitialLoad.WaitAsync(stoppingToken);

        using var consumer = new ConsumerBuilder<Ignore, string>(new ConsumerConfig
        {
            BootstrapServers = _options.BootstrapServers,
            GroupId = _options.GroupId,
            AutoOffsetReset = AutoOffsetReset.Latest,
            EnableAutoCommit = false,
            EnablePartitionEof = false,
            MaxPollIntervalMs = _options.MaxPollIntervalMs,
            SessionTimeoutMs = _options.SessionTimeoutMs
        })
            .SetErrorHandler((_, error) => logger.LogWarning("⚠️ Kafka client error {Code}: {Reason}", error.Code,
                error.Reason))
            .SetPartitionsAssignedHandler((_, partitions) => logger.LogInformation(
                "📡 Partitions assigned: {Partitions}", FormatPartitions(partitions)))
            .SetPartitionsRevokedHandler((_, partitions) => logger.LogInformation(
                "📡 Partitions revoked: {Partitions}", FormatPartitions(partitions.Select(p => p.TopicPartition))))
            .SetPartitionsLostHandler((_, partitions) => logger.LogWarning(
                "⚠️ Partitions lost: {Partitions}", FormatPartitions(partitions.Select(p => p.TopicPartition))))
            .Build();

        consumer.Subscribe(CommentsTopic);
        logger.LogInformation("📡 Kafka consumer subscribed to {Topic} (group {GroupId}, brokers {Brokers})",
            CommentsTopic, _options.GroupId, _options.BootstrapServers);
        health.SetReady(true);

        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                ConsumeResult<Ignore, string> result;
                try
                {
                    result = consumer.Consume(stoppingToken);
                }
                catch (ConsumeException exception)
                {
                    logger.LogError(exception, "❌ Kafka consume failed ({Code})", exception.Error.Code);
                    continue;
                }

                await ProcessAsync(result);
                TryCommit(consumer, result);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
        finally
        {
            health.SetReady(false);
            logger.LogInformation("📡 Kafka consumer shutting down");
            consumer.Close();
        }
    }

    private async Task EnsureTopicAsync()
    {
        using var admin = new AdminClientBuilder(new AdminClientConfig { BootstrapServers = _options.BootstrapServers })
            .Build();
        try
        {
            await admin.CreateTopicsAsync([
                new TopicSpecification
                {
                    Name = CommentsTopic,
                    NumPartitions = Math.Max(1, _options.MinCommentPartitions),
                    ReplicationFactor = 1
                }
            ]);
            logger.LogInformation("🆕 Created Kafka topic {Topic}", CommentsTopic);
        }
        catch (CreateTopicsException exception)
        {
            foreach (var result in exception.Results.Where(r => r.Error.Code != ErrorCode.TopicAlreadyExists))
            {
                logger.LogError("❌ Failed to create topic {Topic}: {Reason}", result.Topic, result.Error.Reason);
            }
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "❌ Failed to ensure Kafka topic {Topic} exists", CommentsTopic);
        }

        await EnsurePartitionCountAsync(admin);
    }

    private async Task EnsurePartitionCountAsync(IAdminClient admin)
    {
        if (_options.MinCommentPartitions <= 0)
        {
            return;
        }

        try
        {
            var current = admin.GetMetadata(CommentsTopic, TimeSpan.FromSeconds(10)).Topics
                .FirstOrDefault(t => t.Topic == CommentsTopic)?.Partitions.Count ?? 0;
            if (current is 0 || current >= _options.MinCommentPartitions)
            {
                logger.LogInformation("📊 Topic {Topic} has {Partitions} partitions", CommentsTopic, current);
                return;
            }

            await admin.CreatePartitionsAsync([
                new PartitionsSpecification { Topic = CommentsTopic, IncreaseTo = _options.MinCommentPartitions }
            ]);
            logger.LogInformation("📊 Increased topic {Topic} from {From} to {To} partitions", CommentsTopic, current,
                _options.MinCommentPartitions);
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "❌ Failed to raise partition count of {Topic} to {Partitions}", CommentsTopic,
                _options.MinCommentPartitions);
        }
    }

    private async Task ProcessAsync(ConsumeResult<Ignore, string> result)
    {
        var stopwatch = Stopwatch.StartNew();
        try
        {
            var comment = JsonSerializer.Deserialize<Comment>(result.Message.Value, KafkaJson.Options);
            if (comment?.CommentBody is null || comment.ThreadBody is null)
            {
                logger.LogWarning("⚠️ Ignoring empty or invalid comment message at {TopicPartitionOffset}",
                    result.TopicPartitionOffset);
                return;
            }

            using var scope = logger.BeginScope(new Dictionary<string, object?>
            {
                ["ForumId"] = comment.ForumId,
                ["DisqusId"] = comment.CommentBody.DisqusId
            });
            await reactor.ReactAsync(comment);
            logger.LogDebug("✅ Reacted to comment at {TopicPartitionOffset} in {ElapsedMs} ms",
                result.TopicPartitionOffset, stopwatch.ElapsedMilliseconds);
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "❌ Processing of comment at {TopicPartitionOffset} failed",
                result.TopicPartitionOffset);
        }
    }

    private void TryCommit(IConsumer<Ignore, string> consumer, ConsumeResult<Ignore, string> result)
    {
        try
        {
            consumer.Commit(result);
        }
        catch (KafkaException exception) when (exception.Error.Code
            is ErrorCode.UnknownMemberId
            or ErrorCode.IllegalGeneration
            or ErrorCode.RebalanceInProgress
            or ErrorCode.GroupCoordinatorNotAvailable
            or ErrorCode.NotCoordinatorForGroup)
        {
            // A rebalance removed us from the group; the uncommitted message is re-consumed after rejoining.
            logger.LogWarning(exception,
                "⚠️ Kafka commit skipped ({Code}) — consumer group rebalanced; message may be reprocessed",
                exception.Error.Code);
        }
        catch (KafkaException exception)
        {
            logger.LogError(exception, "❌ Kafka commit failed ({Code})", exception.Error.Code);
        }
    }

    private static string FormatPartitions(IEnumerable<TopicPartition> partitions) =>
        string.Join(", ", partitions.Select(p => $"{p.Topic}[{p.Partition.Value}]"));
}
