using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Confluent.Kafka;
using Confluent.Kafka.Admin;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Newtonsoft.Json;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Microservice;
using SpectBackend.Entities.Mongo;
using SpectBackend.Exceptions;
using SpectBackend.Interfaces;
using StackExchange.Redis;

namespace SpectBackend.Services
{
    public class KafkaConsumerService : BackgroundService
    {
        private const string CommentsTopic = "comments_raw";
        private const string VotesTopic = "votes_raw";
        private const string TypingTopic = "typing_raw";
        private const string MediaConvertedTopic = "media_converted";
        private const string RegoringsTopic = "regorings";
        private readonly string _bootstrapServers;
        private readonly IConsumer<byte[], string> _consumer;
        private readonly IDatabaseAsync _db;
        private readonly IDisqusEnricher _disqusEnricher;
        private readonly ICommentManagerService _commentManagerService;
        private readonly IKafkaMessagingService _kafkaMessagingService;
        private readonly IMediaHandlerService _mediaHandlerService;
        private readonly IMongoDao _mongoDao;
        private readonly ILogger<KafkaConsumerService> _logger;
        private readonly JsonSerializerSettings _serializerSettings = new()
        {
            DateTimeZoneHandling = DateTimeZoneHandling.Utc
        };

        public KafkaConsumerService(
            IDisqusEnricher disqusEnricher,
            ICommentManagerService commentManagerService,
            IKafkaMessagingService kafkaMessagingService,
            IMongoDao mongoDao,
            IMediaHandlerService mediaHandlerService,
            ILogger<KafkaConsumerService> logger)
        {
            _mediaHandlerService = mediaHandlerService;
            _disqusEnricher = disqusEnricher;
            _commentManagerService = commentManagerService;
            _kafkaMessagingService = kafkaMessagingService;
            _mongoDao = mongoDao;
            _logger = logger;

            var redisHost = Environment.GetEnvironmentVariable("REDIS_HOST") ?? "localhost";
            _db = ConnectionMultiplexer.Connect(redisHost).GetDatabase();

            var bootstrapServers = Environment.GetEnvironmentVariable("KAFKA_BOOTSTRAP_SERVERS")
                                   ?? "localhost:9094";
            _bootstrapServers = bootstrapServers;
            var groupId = Environment.GetEnvironmentVariable("KAFKA_CONSUMER_GROUP_ID")
                          ?? "spect-dotnet-backend";
            _consumer = new ConsumerBuilder<byte[], string>(new ConsumerConfig
            {
                BootstrapServers = bootstrapServers,
                GroupId = groupId,
                AutoOffsetReset = AutoOffsetReset.Latest,
                EnableAutoCommit = false,
                EnablePartitionEof = false,
                // Processing can take a while between polls; avoid the broker
                // evicting this member ("Unknown member") mid-processing.
                MaxPollIntervalMs = int.TryParse(Environment.GetEnvironmentVariable("KAFKA_MAX_POLL_INTERVAL_MS"), out var pollInterval)
                    ? pollInterval
                    : 30 * 60 * 1000,
                SessionTimeoutMs = 45_000
            })
                .SetKeyDeserializer(Deserializers.ByteArray)
                .Build();
        }

        private async Task EnsureTopicsExistAsync()
        {
            var topics = new[] { CommentsTopic, VotesTopic, TypingTopic, MediaConvertedTopic, RegoringsTopic, "media_convert_requests", "saved_media" };
            using var admin = new AdminClientBuilder(new AdminClientConfig { BootstrapServers = _bootstrapServers }).Build();
            try
            {
                await admin.CreateTopicsAsync(topics.Select(topic => new TopicSpecification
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
                    _logger.LogError("❌ Failed to create topic {Topic}: {Reason}", result.Topic, result.Error.Reason);
                }
            }
            catch (Exception exception)
            {
                _logger.LogError(exception, "❌ Failed to ensure Kafka topics exist");
            }
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            await EnsureTopicsExistAsync();
            _consumer.Subscribe(new[] { CommentsTopic, VotesTopic, TypingTopic, MediaConvertedTopic });
            _logger.LogInformation("📡 Kafka consumer subscribed to {CommentsTopic}, {VotesTopic}, {TypingTopic} and {MediaConvertedTopic}",
                CommentsTopic, VotesTopic, TypingTopic, MediaConvertedTopic);

            try
            {
                while (!stoppingToken.IsCancellationRequested)
                {
                    ConsumeResult<byte[], string> result;
                    try
                    {
                        result = _consumer.Consume(stoppingToken);
                    }
                    catch (ConsumeException exception)
                    {
                        _logger.LogError(exception, "❌ Kafka consume failed");
                        continue;
                    }

                    await ProcessMessageAsync(result);
                    TryCommit(result);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
            }
            finally
            {
                _consumer.Close();
            }
        }

        private void TryCommit(ConsumeResult<byte[], string> result)
        {
            try
            {
                _consumer.Commit(result);
            }
            catch (KafkaException exception) when (exception.Error.Code
                is ErrorCode.UnknownMemberId
                or ErrorCode.IllegalGeneration
                or ErrorCode.RebalanceInProgress
                or ErrorCode.GroupCoordinatorNotAvailable
                or ErrorCode.NotCoordinatorForGroup)
            {
                // A rebalance removed us from the group (or the coordinator moved).
                // The uncommitted message will be re-consumed after rejoining.
                _logger.LogWarning(exception,
                    "⚠️ Kafka commit skipped ({Code}) — consumer group rebalanced; message may be reprocessed",
                    exception.Error.Code);
            }
            catch (KafkaException exception)
            {
                _logger.LogError(exception, "❌ Kafka commit failed ({Code})", exception.Error.Code);
            }
        }

        private Task ProcessMessageAsync(ConsumeResult<byte[], string> result)
        {
            return result.Topic switch
            {
                CommentsTopic => ProcessCommentAsync(result.Message.Value),
                VotesTopic => ProcessVoteAsync(result.Message.Value),
                TypingTopic => ProcessTypingAsync(result.Message.Value),
                MediaConvertedTopic => ProcessConvertedMediaAsync(result.Message.Value),
                _ => Task.CompletedTask
            };
        }

        private async Task ProcessTypingAsync(string message)
        {
            try
            {
                var typing = JsonConvert.DeserializeObject<TypingSignal>(message, _serializerSettings);
                if (typing == null || string.IsNullOrWhiteSpace(typing.Thread))
                {
                    _logger.LogWarning("⚠️ Ignoring empty or invalid typing message");
                    return;
                }

                await _kafkaMessagingService.PublishAsync("ticks", TickEvent.OfTyping(typing));
            }
            catch (Exception exception)
            {
                _logger.LogError(exception, "❌ Typing processing error");
            }
        }

        private async Task ProcessConvertedMediaAsync(string message)
        {
            try
            {
                var converted = System.Text.Json.JsonSerializer.Deserialize<MediaConversionResult>(message,
                    new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
                if (converted?.Media == null || converted.Media.Count == 0)
                {
                    _logger.LogWarning("⚠️ Ignoring empty or invalid converted media message");
                    return;
                }

                await _mediaHandlerService.SaveConvertedMediaAsync(converted);
            }
            catch (Exception exception)
            {
                _logger.LogError(exception, "❌ Converted media processing error");
            }
        }

        private async Task ProcessVoteAsync(string message)
        {
            var vote = JsonConvert.DeserializeObject<DisqusVote>(message, _serializerSettings);
            if (vote == null)
            {
                _logger.LogWarning("⚠️ Ignoring empty or invalid vote message");
                return;
            }

            var tickEvent = TickEvent.Of(vote);
            await _kafkaMessagingService.PublishAsync("votes", vote);
            await _kafkaMessagingService.PublishAsync("ticks", tickEvent);
            await _mongoDao.AppendVoteAsync(vote);
        }

        private async Task<DisqusThread> GetDisqusThread(Comment comment)
        {
            var threadId = comment?.ThreadBody?.ThreadId;
            if (threadId == null)
            {
                throw new NoThreadIdException(comment);
            }

            var threadRawValue = await _db.StringGetAsync($"T.I.{threadId}");
            return JsonConvert.DeserializeObject<DisqusThread>(threadRawValue.ToString(), _serializerSettings);
        }

        private async Task ProcessCommentAsync(string message)
        {
            try
            {
                var comment = JsonConvert.DeserializeObject<Comment>(message, _serializerSettings);
                if (comment == null)
                {
                    _logger.LogWarning("⚠️ Ignoring empty or invalid comment message");
                    return;
                }

                var thread = await GetDisqusThread(comment);
                await _disqusEnricher.UpdateThreadData(thread);
                await _commentManagerService.PushNewComment(comment);
                var tickEvent = TickEvent.Of(comment);
                await _kafkaMessagingService.PublishAsync("comments", comment);
                await _kafkaMessagingService.PublishAsync("ticks", tickEvent);
            }
            catch (Exception exception)
            {
                _logger.LogError(exception, "❌ Comment processing error");
            }
        }

        public override void Dispose()
        {
            _consumer.Dispose();
            base.Dispose();
        }
    }
}