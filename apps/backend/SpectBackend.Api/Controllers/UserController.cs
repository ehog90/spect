using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using SpectBackend.Constants;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using StackExchange.Redis;

namespace SpectBackend.Controllers
{
    [Route("/api/users")]
    public class UserController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IConnectionMultiplexer _redis;
        private readonly ILogger<UserController> _logger;

        public UserController(IMongoDao mongoDao, IConnectionMultiplexer redis, ILogger<UserController> logger)
        {
            _mongoDao = mongoDao;
            _redis = redis;
            _logger = logger;
        }

        // Tells every reactor replica to reload its flagbotted users. A failed publish must not fail the
        // request: the change is already stored and the reactors also reload periodically.
        private async Task PublishFlagbotChangeAsync(string action, string userId)
        {
            try
            {
                var receivers = await _redis.GetSubscriber()
                    .PublishAsync(RedisChannel.Literal(RedisChannels.FlagbotChanged), $"{action}:{userId}");
                _logger.LogInformation("Published {Action} for user {UserId} to {Receivers} subscribers", action,
                    userId, receivers);
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "Failed to publish {Action} for user {UserId} on Redis", action,
                    userId);
            }
        }

        private ActionResult<User> MapToObject(FullUserData result, bool includeForumActivity = false,
            bool includeBenchmarkHistory = false, bool includeHourlyStat = false)
        {
            if (result == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(Entities.Intermediate.User.FromMongoObject(result,
                includeForumActivity: includeForumActivity, includeBenchmarkHistory: includeBenchmarkHistory,
                includeHourlyStat: includeHourlyStat));
        }

        private User MapUserObject(FullUserData result, bool includeForumActivity = false,
            bool includeBenchmarkHistory = false, bool includeHourlyStat = false)
        {
            return Entities.Intermediate.User.FromMongoObject(result,
                includeForumActivity: includeForumActivity, includeBenchmarkHistory: includeBenchmarkHistory,
                includeHourlyStat: includeHourlyStat);
        }

        [HttpGet("{userId}")]
        public async Task<ActionResult<User>> GetForumStatistics([FromRoute] string userId,
            [FromQuery] bool includeHourlyStat = false,
            [FromQuery] bool includeForumActivity = false,
            [FromQuery] bool includeBenchmarkHistory = false,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest",
            CancellationToken cancellationToken = default)

        {
            var result = await _mongoDao.FindUserAsync(userId, cancellationToken);
            if (result == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(
                Entities.Intermediate.User.FromMongoObject(result, ianaTimeZoneId, includeHourlyStat,
                    includeForumActivity, includeBenchmarkHistory));
        }

        [HttpPut("{userId}/flagbot")]
        public async Task<ActionResult<User>> FlagbotUser([FromRoute] string userId,
            CancellationToken cancellationToken)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't set flagbot for own profile");
            }

            var result = await _mongoDao.FlagbotUserAsync(cancellationToken, userId);
            await PublishFlagbotChangeAsync("flagbot", userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/unflagbot")]
        public async Task<ActionResult<User>> UnflagbotUser([FromRoute] string userId,
            CancellationToken cancellationToken)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't unset flagbot for own profile");
            }

            var result = await _mongoDao.UnflagbotUserAsync(cancellationToken, userId);
            await PublishFlagbotChangeAsync("unflagbot", userId);
            return MapToObject(result);
        }

        [HttpGet("flagbotted")]
        public async Task<List<User>> GetFlagbottedUsers(CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetFlagbottedUsersAsync(cancellationToken);
            return result.Select(x => MapUserObject(x)).ToList();
        }

        [HttpPost("bulk-fetch-activities")]
        public async Task<ActionResult<IEnumerable<UserForumAcivity>>> BulkFetchUserActivities(
            [FromBody] BulkUserInfoRequest bulkUserInfoRequest, CancellationToken cancellationToken)
        {
            var result = await _mongoDao.BulkFetchUserForumActivitiesAsync(bulkUserInfoRequest.UserIds.ToHashSet(),
                cancellationToken);
            return new OkObjectResult(result);
        }

        [HttpGet("recent-user-activity")]
        public async Task<List<RecentUserActivity>> GetRecentUserActivity(CancellationToken cancellationToken)
        {
            var comments = await _mongoDao.GetRecentCommentsAsync(cancellationToken);
            return comments.GetRecentAciivityEntries();
        }
    }
}