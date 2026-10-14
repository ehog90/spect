using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Constants;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/users")]
    public class UserController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IRedisCacheClient _redisCacheClient;

        public UserController(IMongoDao mongoDao, IRedisCacheClient redisCacheClient)
        {
            _mongoDao = mongoDao;
            _redisCacheClient = redisCacheClient;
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

        [HttpGet("{userId}/metrics")]
        public async Task<ActionResult<ActivityMetrics>> GetUserMetrics([FromRoute] string userId,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest",
            CancellationToken cancellationToken = default)

        {
            var result = await _mongoDao.FindUserAsync(userId, cancellationToken);
            if (result == null)
            {
                return new NotFoundResult();
            }

            User user = Entities.Intermediate.User.FromMongoObject(result, ianaTimeZoneId, includeHourlyStat: true);
            return new OkObjectResult(user.CalculateActivityMetrics());
        }


        [HttpPut("{userId}/block")]
        public async Task<ActionResult<User>> BlockUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.BlockUserAsync(userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/unblock")]
        public async Task<ActionResult<User>> UnblockUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.UnblockUserAsync(userId);
            return MapToObject(result);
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
            return MapToObject(result);
        }

        [HttpGet("flagbotted")]
        public async Task<List<User>> GetFlagbottedUsers(CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetFlagbottedUsersAsync(cancellationToken);
            return result.Select(x => MapUserObject(x)).ToList();
        }

        [HttpPut("{userId}/label")]
        public async Task<ActionResult<User>> AddLabelToUser([FromRoute] string userId,
            [FromQuery] string label)
        {
            var result = await _mongoDao.AddLabelToUserAsync(userId, label);
            return MapToObject(result);
        }

        [HttpPut("{userId}/custom-name")]
        public async Task<ActionResult<User>> AddCustomNameToUser([FromRoute] string userId,
            [FromQuery] string customName)
        {
            var result = await _mongoDao.AddCustomNameToUserAsync(userId, customName);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/custom-name")]
        public async Task<ActionResult<User>> RemoveCustomNameFromUser([FromRoute] string userId)
        {
            var result = await _mongoDao.RemoveCustomNameFromUserAsync(userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/label")]
        public async Task<ActionResult<User>> RemoveLabelFromUser([FromRoute] string userId)
        {
            var result = await _mongoDao.RemoveLabelFromUserAsync(userId);
            return MapToObject(result);
        }

        [HttpPost("bulk-find-users")]
        public async Task<ActionResult<IEnumerable<User>>> BulkFindUsers(
            [FromBody] BulkUserInfoRequest bulkUserInfoRequest)
        {
            if (bulkUserInfoRequest?.UserIds == null || !bulkUserInfoRequest.UserIds.Any())
                return new OkObjectResult(Array.Empty<UserData>());

            var result = await _redisCacheClient.GetUserData(bulkUserInfoRequest.UserIds.ToHashSet());
            return new OkObjectResult(result);
        }

        [HttpGet("search-users")]
        public async Task<ActionResult<IEnumerable<User>>> SearchUsers(CancellationToken cancellationToken,
            [FromQuery] string keyword, [FromQuery] int limit = 10, [FromQuery] bool ignoreHistoricNames = true)
        {
            limit = limit.ValidateBetween(0, 100);
            if (string.IsNullOrEmpty(keyword))
            {
                return new NoContentResult();
            }

            var results = await _mongoDao.SearchUsersAsync(keyword, cancellationToken, ignoreHistoricNames);
            return new OkObjectResult(results.Take(limit)
                .OrderBy(x => Math.Abs(keyword.Length - x.LastKnownNames.DisplayName.Length))
                .ThenByDescending(x => x.LastSeen));
        }


        [HttpGet("labels/{label}")]
        public async Task<ActionResult<IEnumerable<User>>> GetProfilesUnderLabel(
            [FromRoute] string label,
            [FromQuery] string excludedUserId = null,
            [FromQuery] bool includeHourlyStat = false,
            [FromQuery] bool includeForumActivity = false,
            [FromQuery] bool includeBenchmarkHistory = false,
            CancellationToken cancellationToken = default
        )
        {
            var result = await _mongoDao.GetUsersUnderLabelAsync(label.ToLowerInvariant(), cancellationToken);
            if (excludedUserId != null)
            {
                result = result.Where(x => x.UserId != excludedUserId);
            }

            return new OkObjectResult(result.Select(x => Entities.Intermediate.User.FromMongoObject(x,
                includeHourlyStat: includeHourlyStat, includeForumActivity: includeForumActivity,
                includeBenchmarkHistory: includeBenchmarkHistory)));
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

        [HttpGet("search-users-cache")]
        public async Task<List<UserData>> SearchUsersCache([FromQuery] string keyword, [FromQuery] int limit = 10)
        {
            var results = await _redisCacheClient.SearchForUsers(keyword?.ToLowerInvariant() ?? "");
            var users = await _redisCacheClient.GetUserData(results);
            return users
                .OrderByDescending(r => r?.LastSeen)
                .Take(limit)
                .ToList();
        }
    }
}