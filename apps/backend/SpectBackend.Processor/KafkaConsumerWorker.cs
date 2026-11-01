using System.Text.Json;
using Confluent.Kafka;
using Confluent.Kafka.Admin;
using Microsoft.Extensions.Options;
using Newtonsoft.Json;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Microservice;
using SpectBackend.Entities.Mongo;
using SpectBackend.Exceptions;
using SpectBackend.Interfaces;
using StackExchange.Redis;

namespace SpectBackend.Processor;

public sealed class KafkaConsumerWorker(
    IOptions<KafkaOptions> options,
    IConnectionMultiplexer redis,
    IDisqusEnricher disqusEnricher,
    CommentProcessor commentProcessor,
    IKafkaMessagingService kafka,
    IMongoDao mongoDao,
    IMediaHandlerService mediaHandlerService,
    ReferenceDataCache referenceData,
    WorkerHealthState health,
    ILogger<KafkaConsumerWorker> logger) : BackgroundService
{
    private const string CommentsTopic = "comments_raw";
    private const string VotesTopic = "votes_raw";
    private const string TypingTopic = "typing_raw";
    private const string MediaConvertedTopic = "media_converted";

    private static readonly string[] AllTopics =
    [
        CommentsTopic, VotesTopic, TypingTopic, MediaConvertedTopic,
        "regorings", "media_convert_requests", "saved_media"
    ];

    private static readonly string[] SubscribedTopics = [CommentsTopic, VotesTopic, TypingTopic, MediaConvertedTopic];

    private static readonly Newtonsoft.Json.JsonSerializerSettings NewtonsoftSettings = new()
    {
        DateTimeZoneHandling = DateTimeZoneHandling.Utc
    };

    private static readonly JsonSerializerOptions WebOptions = new(JsonSerializerDefaults.Web);

    private readonly KafkaOptions _options = options.Value;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Yield();
        await EnsureTopicsExistAsync();
        await referenceData.InitialLoad.WaitAsync(stoppingToken);

        using var consumer = new ConsumerBuilder<byte[], string>(new ConsumerConfig
        {
            BootstrapServers = _options.BootstrapServers,
            GroupId = _options.GroupId,
            AutoOffsetReset = AutoOffsetReset.Latest,
            EnableAutoCommit = false,
            EnablePartitionEof = false,
            // Processing can take a while between polls; avoid the broker evicting this member mid-processing.
            MaxPollIntervalMs = _options.MaxPollIntervalMs,
            SessionTimeoutMs = _options.SessionTimeoutMs
        }).SetKeyDeserializer(Deserializers.ByteArray).Build();

        consumer.Subscribe(SubscribedTopics);
        logger.LogInformation("📡 Kafka consumer subscribed to {Topics} (group {GroupId})",
            string.Join(", ", SubscribedTopics), _options.GroupId);
        health.SetReady(true);

        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                ConsumeResult<byte[], string> result;
                try
                {
                    result = consumer.Consume(stoppingToken);
                }
                catch (ConsumeException exception)
                {
                    logger.LogError(exception, "❌ Kafka consume failed");
                    continue;
                }

                await ProcessMessageAsync(result);
                TryCommit(consumer, result);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
        finally
        {
            health.SetReady(false);
            consumer.Close();
        }
    }

    private async Task EnsureTopicsExistAsync()
    {
        using var admin = new AdminClientBuilder(new AdminClientConfig { BootstrapServers = _options.BootstrapServers })
            .Build();
        try
        {
            await admin.CreateTopicsAsync(AllTopics.Select(topic => new TopicSpecification
            {
                Name = topic,
                NumPartitions = 1,
                ReplicationFactor = 1
            }));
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
            logger.LogError(exception, "❌ Failed to ensure Kafka topics exist");
        }
    }

    private void TryCommit(IConsumer<byte[], string> consumer, ConsumeResult<byte[], string> result)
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

    private async Task ProcessMessageAsync(ConsumeResult<byte[], string> result)
    {
        try
        {
            await (result.Topic switch
            {
                CommentsTopic => ProcessCommentAsync(result.Message.Value),
                VotesTopic => ProcessVoteAsync(result.Message.Value),
                TypingTopic => ProcessTypingAsync(result.Message.Value),
                MediaConvertedTopic => ProcessConvertedMediaAsync(result.Message.Value),
                _ => Task.CompletedTask
            });
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "❌ Processing of {Topic} message failed", result.Topic);
        }
    }

    private async Task ProcessTypingAsync(string message)
    {
        var typing = JsonConvert.DeserializeObject<TypingSignal>(message, NewtonsoftSettings);
        if (typing is null || string.IsNullOrWhiteSpace(typing.Thread))
        {
            logger.LogWarning("⚠️ Ignoring empty or invalid typing message");
            return;
        }

        await kafka.PublishAsync("ticks", TickEvent.OfTyping(typing));
    }

    private async Task ProcessConvertedMediaAsync(string message)
    {
        var converted = System.Text.Json.JsonSerializer.Deserialize<MediaConversionResult>(message, WebOptions);
        if (converted?.Media is not { Count: > 0 })
        {
            logger.LogWarning("⚠️ Ignoring empty or invalid converted media message");
            return;
        }

        await mediaHandlerService.SaveConvertedMediaAsync(converted);
    }

    private async Task ProcessVoteAsync(string message)
    {
        var vote = JsonConvert.DeserializeObject<DisqusVote>(message, NewtonsoftSettings);
        if (vote is null)
        {
            logger.LogWarning("⚠️ Ignoring empty or invalid vote message");
            return;
        }

        await kafka.PublishAsync("votes", vote);
        await kafka.PublishAsync("ticks", TickEvent.Of(vote));
        await mongoDao.AppendVoteAsync(vote);

        // Only cast votes (±1) count as activity; a retraction (0) is not a new vote on the thread.
        if (vote.Vote is 1 or -1)
        {
            await mongoDao.IncrementThreadStatsAsync(vote.ThreadId, DateTime.UtcNow, comments: 0, votes: 1);
        }
    }

    private async Task ProcessCommentAsync(string message)
    {
        var comment = JsonConvert.DeserializeObject<Comment>(message, NewtonsoftSettings);
        if (comment is null)
        {
            logger.LogWarning("⚠️ Ignoring empty or invalid comment message");
            return;
        }

        var thread = await GetDisqusThreadAsync(comment);
        if (thread is null)
        {
            logger.LogWarning("⚠️ Thread {ThreadId} not found in cache", comment.ThreadBody.ThreadId);
        }
        else
        {
            await disqusEnricher.UpdateThreadData(thread);
        }

        await commentProcessor.PushNewCommentAsync(comment);
        await kafka.PublishAsync("comments", comment);
        await kafka.PublishAsync("ticks", TickEvent.Of(comment));
    }

    private async Task<DisqusThread?> GetDisqusThreadAsync(Comment comment)
    {
        var threadId = comment.ThreadBody?.ThreadId ?? throw new NoThreadIdException(comment);
        var raw = await redis.GetDatabase().StringGetAsync($"T.I.{threadId}");
        return raw.IsNullOrEmpty
            ? null
            : JsonConvert.DeserializeObject<DisqusThread>(raw.ToString(), NewtonsoftSettings);
    }
}
