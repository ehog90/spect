using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Threading.Tasks;
using System.Threading.Tasks.Dataflow;
using Microsoft.AspNetCore.SignalR;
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
    public class RedisService : IRedisService
    {
        private readonly string _commentsChannel = "COMMENTS";
        private readonly string _bulkCommentsChannel = "BULK_COMMENTS";
        private readonly string _votesChannel = "VOTES";
        private readonly string _redisConnString;
        private readonly IDatabaseAsync _db;
        private readonly ConnectionMultiplexer _redisConnection;

        private readonly IDisqusEnricher _disqusEnricher;
        private readonly ICommentManagerService _commentManagerService;
        private readonly IKafkaMessagingService _kafkaMessagingService;
        private readonly IHubContext<CommentEventsHub, ICommentEventsHub> _commentEventsHub;
        private readonly IHubContext<TickEventsHub, ITickEventsHub> _tickEventsHub;
        private readonly IHubContext<VoteEventsHub, IVoteEventsHub> _voteEventsHub;
        private readonly ILogger<RedisService> _logger;
        private readonly IMongoDao _mongoDao;
        private readonly ActionBlock<RedisValue> _commentBlock;
        private readonly ActionBlock<RedisValue> _bulkCommentBlock;
        private readonly JsonSerializerSettings SerializerSettings = new JsonSerializerSettings
            { DateTimeZoneHandling = DateTimeZoneHandling.Utc };

        public RedisService(
            IDisqusEnricher disqusEnricher,
            ICommentManagerService commentManagerService,
            IKafkaMessagingService kafkaMessagingService,
            IHubContext<CommentEventsHub, ICommentEventsHub> commentEventsHub,
            IHubContext<TickEventsHub, ITickEventsHub> tickEventsHub,
            IHubContext<VoteEventsHub, IVoteEventsHub> voteEventsHub,
            IMongoDao mongoDao,
            ILogger<RedisService> logger)
        {
            _disqusEnricher = disqusEnricher;
            _commentManagerService = commentManagerService;
            _kafkaMessagingService = kafkaMessagingService;
            _commentEventsHub = commentEventsHub;
            _tickEventsHub = tickEventsHub;
            _voteEventsHub = voteEventsHub;
            _mongoDao = mongoDao;
            _logger = logger;
            _redisConnString = Environment.GetEnvironmentVariable("REDIS_HOST") ?? "localhost";
            _redisConnection = ConnectionMultiplexer.Connect(_redisConnString);
            _db = _redisConnection.GetDatabase();
            _commentBlock = new ActionBlock<RedisValue>(ProcessCommentAsync,
                new ExecutionDataflowBlockOptions { MaxDegreeOfParallelism = 4, BoundedCapacity = 1000 });
            _bulkCommentBlock = new ActionBlock<RedisValue>(ProcessBulkCommentsAsync,
                new ExecutionDataflowBlockOptions { MaxDegreeOfParallelism = 2, BoundedCapacity = 100 });
            _logger.LogInformation("Connected to Redis at {RedisHost}", _redisConnString);

            var subscriber = _redisConnection.GetSubscriber();
            subscriber.Subscribe(_commentsChannel, (channel, message) =>
            {
                if (!_commentBlock.Post(message))
                {
                    _logger.LogWarning("Comment processing queue is full; dropping message");
                }
            });
            subscriber.Subscribe(_bulkCommentsChannel, (channel, message) =>
            {
                if (!_bulkCommentBlock.Post(message))
                {
                    _logger.LogWarning("Bulk comment processing queue is full; dropping message");
                }
            });
            subscriber.Subscribe(_votesChannel, async (channel, message) =>
            {
                var vote = JsonConvert.DeserializeObject<DisqusVote>(message.ToString(), SerializerSettings);
                await _voteEventsHub?.Clients?.All.Vote(vote)!;
                var tickEvent = TickEvent.Of(vote);
                await _tickEventsHub?.Clients?.All.LiveTick(tickEvent)!;
                await _kafkaMessagingService.PublishAsync("votes", vote);
                await _kafkaMessagingService.PublishAsync("ticks", tickEvent);
                await _mongoDao.AppendVoteAsync(vote);
            });
        }

        private async Task ProcessBulkCommentsAsync(RedisValue message)
        {
            var comments = JsonConvert.DeserializeObject<List<Comment>>(message.ToString(), SerializerSettings);
            if (comments != null)
            {
                _logger.LogInformation("Incoming bulk comments: {CommentsCount}", comments.Count);
                foreach (var comment in comments)
                {
                    try
                    {
                        var thread = await GetDisqusThread(comment);
                        await _disqusEnricher.UpdateThreadData(thread);
                        await _commentManagerService.PushNewComment(comment);
                        await _commentEventsHub?.Clients?.All.Comment(comment)!;
                        var tickEvent = TickEvent.Of(comment);
                        await _tickEventsHub?.Clients?.All.LiveTick(tickEvent)!;
                        await _kafkaMessagingService.PublishAsync("comments", comment);
                        await _kafkaMessagingService.PublishAsync("ticks", tickEvent);
                    }
                    catch (Exception exception)
                    {
                        _logger.LogError("Bulk Comment processing error: {Exception}", exception);
                    }
                }
            }
            _logger.LogInformation("Bulk comments processed");
        }

        private async Task<DisqusThread> GetDisqusThread(Comment comment)
        {
            var threadId = comment?.ThreadBody?.ThreadId;
            if (threadId == null)
            {
                throw new NoThreadIdException(comment);
            }
            var threadRawValue = await _db.StringGetAsync($"T.I.{comment?.ThreadBody?.ThreadId}");
            var thread = JsonConvert.DeserializeObject<DisqusThread>(threadRawValue.ToString(), SerializerSettings);
            return thread;
        }
        
        private async Task ProcessCommentAsync(RedisValue message)
        {
            try
            {
                var comment = JsonConvert.DeserializeObject<Comment>(message.ToString(), SerializerSettings);
                var thread = await GetDisqusThread(comment);
                await _disqusEnricher.UpdateThreadData(thread);
                await _commentManagerService.PushNewComment(comment);
                await _commentEventsHub?.Clients.All.Comment(comment)!;
                var tickEvent = TickEvent.Of(comment);
                await _tickEventsHub?.Clients.All.LiveTick(tickEvent)!;
                await _kafkaMessagingService.PublishAsync("comments", comment);
                await _kafkaMessagingService.PublishAsync("ticks", tickEvent);
            }
            catch (Exception exception)
            {
                _logger.LogError("Comment processing error: {Exception}", exception);
            }
        }
    }
}