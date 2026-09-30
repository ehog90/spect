using System;
using System.Threading;
using System.Threading.Tasks;
using Confluent.Kafka;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Newtonsoft.Json;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Exceptions;
using SpectBackend.Interfaces;
using SpectBackend.Interfaces.SignalRHubs;
using SpectBackend.SignalRHubs;
using StackExchange.Redis;

namespace SpectBackend.Services
{
    public class KafkaConsumerService : BackgroundService
    {
        private const string CommentsTopic = "comments_raw";
        private const string VotesTopic = "votes_raw";
        private readonly IConsumer<byte[], string> _consumer;
        private readonly IDatabaseAsync _db;
        private readonly IDisqusEnricher _disqusEnricher;
        private readonly ICommentManagerService _commentManagerService;
        private readonly IKafkaMessagingService _kafkaMessagingService;
        private readonly IHubContext<CommentEventsHub, ICommentEventsHub> _commentEventsHub;
        private readonly IHubContext<TickEventsHub, ITickEventsHub> _tickEventsHub;
        private readonly IHubContext<VoteEventsHub, IVoteEventsHub> _voteEventsHub;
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
            IHubContext<CommentEventsHub, ICommentEventsHub> commentEventsHub,
            IHubContext<TickEventsHub, ITickEventsHub> tickEventsHub,
            IHubContext<VoteEventsHub, IVoteEventsHub> voteEventsHub,
            IMongoDao mongoDao,
            ILogger<KafkaConsumerService> logger)
        {
            _disqusEnricher = disqusEnricher;
            _commentManagerService = commentManagerService;
            _kafkaMessagingService = kafkaMessagingService;
            _commentEventsHub = commentEventsHub;
            _tickEventsHub = tickEventsHub;
            _voteEventsHub = voteEventsHub;
            _mongoDao = mongoDao;
            _logger = logger;

            var redisHost = Environment.GetEnvironmentVariable("REDIS_HOST") ?? "localhost";
            _db = ConnectionMultiplexer.Connect(redisHost).GetDatabase();

            var bootstrapServers = Environment.GetEnvironmentVariable("KAFKA_BOOTSTRAP_SERVERS")
                                   ?? "localhost:9094";
            var groupId = Environment.GetEnvironmentVariable("KAFKA_CONSUMER_GROUP_ID")
                          ?? "spect-dotnet-backend";
            _consumer = new ConsumerBuilder<byte[], string>(new ConsumerConfig
            {
                BootstrapServers = bootstrapServers,
                GroupId = groupId,
                AutoOffsetReset = AutoOffsetReset.Latest,
                EnableAutoCommit = false,
                EnablePartitionEof = false
            })
                .SetKeyDeserializer(Deserializers.ByteArray)
                .Build();
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            _consumer.Subscribe(new[] { CommentsTopic, VotesTopic });
            _logger.LogInformation("Kafka consumer subscribed to {CommentsTopic} and {VotesTopic}",
                CommentsTopic, VotesTopic);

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
                        _logger.LogError(exception, "Kafka consume failed");
                        continue;
                    }

                    await ProcessMessageAsync(result);
                    _consumer.Commit(result);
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

        private Task ProcessMessageAsync(ConsumeResult<byte[], string> result)
        {
            return result.Topic switch
            {
                CommentsTopic => ProcessCommentAsync(result.Message.Value),
                VotesTopic => ProcessVoteAsync(result.Message.Value),
                _ => Task.CompletedTask
            };
        }

        private async Task ProcessVoteAsync(string message)
        {
            var vote = JsonConvert.DeserializeObject<DisqusVote>(message, _serializerSettings);
            if (vote == null)
            {
                _logger.LogWarning("Ignoring empty or invalid vote message");
                return;
            }

            await _voteEventsHub.Clients.All.Vote(vote);
            var tickEvent = TickEvent.Of(vote);
            await _tickEventsHub.Clients.All.LiveTick(tickEvent);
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
                    _logger.LogWarning("Ignoring empty or invalid comment message");
                    return;
                }

                var thread = await GetDisqusThread(comment);
                await _disqusEnricher.UpdateThreadData(thread);
                await _commentManagerService.PushNewComment(comment);
                await _commentEventsHub.Clients.All.Comment(comment);
                var tickEvent = TickEvent.Of(comment);
                await _tickEventsHub.Clients.All.LiveTick(tickEvent);
                await _kafkaMessagingService.PublishAsync("comments", comment);
                await _kafkaMessagingService.PublishAsync("ticks", tickEvent);
            }
            catch (Exception exception)
            {
                _logger.LogError(exception, "Comment processing error");
            }
        }

        public override void Dispose()
        {
            _consumer.Dispose();
            base.Dispose();
        }
    }
}