using System;
using System.Collections.Generic;
using System.Text.Json;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;
using Newtonsoft.Json;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;
using SpectBackend.Interfaces.SignalRHubs;
using SpectBackend.SignalRHubs;
using StackExchange.Redis;

namespace SpectBackend.Services
{
    public class RedisMessageHandler : IRedisMessageHandler
    {
        private readonly string _commentsChannel = "COMMENTS";
        private readonly string _bulkCommentsChannel = "BULK_COMMENTS";
        private readonly string _votesChannel = "VOTES";
        private readonly string _redisConnString;
        private readonly IDatabaseAsync _db;
        private readonly ConnectionMultiplexer _redisConnection;

        private readonly IDisqusEnricher _disqusEnricher;
        private readonly ICommentManagerService _commentManagerService;
        private readonly IHubContext<CommentEventsHub, ICommentEventsHub> _commentEventsHub;
        private readonly IHubContext<TickEventsHub, ITickEventsHub> _tickEventsHub;
        private readonly IHubContext<VoteEventsHub, IVoteEventsHub> _voteEventsHub;
        private readonly ILogger<RedisMessageHandler> _logger;
        private readonly IMongoDao _mongoDao;

        public RedisMessageHandler(
            IDisqusEnricher disqusEnricher,
            ICommentManagerService commentManagerService,
            IHubContext<CommentEventsHub, ICommentEventsHub> commentEventsHub,
            IHubContext<TickEventsHub, ITickEventsHub> tickEventsHub,
            IHubContext<VoteEventsHub, IVoteEventsHub> voteEventsHub,
            IMongoDao mongoDao,
            ILogger<RedisMessageHandler> logger)
        {
            _disqusEnricher = disqusEnricher;
            _commentManagerService = commentManagerService;
            _commentEventsHub = commentEventsHub;
            _tickEventsHub = tickEventsHub;
            _voteEventsHub = voteEventsHub;
            _mongoDao = mongoDao;
            _logger = logger;
            _redisConnString = Environment.GetEnvironmentVariable("REDIS_HOST") ?? "localhost";
            _redisConnection = ConnectionMultiplexer.Connect(_redisConnString);
            _db = _redisConnection.GetDatabase();

            var subscriber = _redisConnection.GetSubscriber();
            subscriber.Subscribe(_commentsChannel, HandleComments);
            subscriber.Subscribe(_bulkCommentsChannel, HandleBulkComments);
            subscriber.Subscribe(_votesChannel, async (channel, message) =>
            {
                var vote = JsonConvert.DeserializeObject<DisqusVote>(message.ToString());
                await _voteEventsHub?.Clients?.All.Vote(vote)!;
                await _tickEventsHub?.Clients?.All.LiveTick(TickEvent.Of(vote))!;
                await _mongoDao.AppendVoteAsync(vote);
            });
        }

        private async void HandleBulkComments(RedisChannel channel, RedisValue message)
        {
            var comments = JsonConvert.DeserializeObject<List<Comment>>(message.ToString());
            if (comments != null)
            {
                _logger.LogInformation("Incoming bulk comments: {CommentsCount}", comments.Count);
                foreach (var comment in comments)
                {
                    try
                    {
                        await _disqusEnricher.EnrichWithThreadAsync(comment);
                        await _commentManagerService.PushNewComment(comment);
                        await _commentEventsHub?.Clients?.All.Comment(comment)!;
                        await _tickEventsHub?.Clients?.All.LiveTick(TickEvent.Of(comment))!;
                    }
                    catch (Exception exception)
                    {
                        _logger.LogError("Bulk Comment processing error: {Exception}", exception);
                    }
                }
            }
            _logger.LogInformation("Bulk comments processed");
        }

        private async void HandleComments(RedisChannel channel, RedisValue message)
        {
            try
            {
                var comment = JsonConvert.DeserializeObject<Comment>(message.ToString());
                await _disqusEnricher.EnrichWithThreadAsync(comment);
                await _commentManagerService.PushNewComment(comment);
                await _commentEventsHub?.Clients?.All.Comment(comment)!;
                await _tickEventsHub?.Clients?.All.LiveTick(TickEvent.Of(comment))!;
            }
            catch (Exception exception)
            {
                _logger.LogError("Comment processing error: {Exception}", exception);
            }
        }
    }
}