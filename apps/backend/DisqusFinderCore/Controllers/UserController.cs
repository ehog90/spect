using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration.UserSecrets;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/users")]
    public class UserController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IUserService _userService;
        private readonly IHttpContextAccessor _httpContextAccessor;

        public UserController(IMongoDao mongoDao, IUserService userService, IHttpContextAccessor httpContextAccessor)
        {
            _mongoDao = mongoDao;
            _userService = userService;
            _httpContextAccessor = httpContextAccessor;
        }

        private ActionResult<ExtendedUser> MapToObject(FullExtendedUserData result, bool includeForumActivity = false,
            bool includeBenchmarkHistory = false, bool includeHourlyStat = false)
        {
            if (result == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(ExtendedUser.FromMongoObject(result,
                includeForumActivity: includeForumActivity, includeBenchmarkHistory: includeBenchmarkHistory,
                includeHourlyStat: includeHourlyStat));
        }
        
        private ExtendedUser MapUserObject(FullExtendedUserData result, bool includeForumActivity = false,
            bool includeBenchmarkHistory = false, bool includeHourlyStat = false)
        {
            return ExtendedUser.FromMongoObject(result,
                includeForumActivity: includeForumActivity, includeBenchmarkHistory: includeBenchmarkHistory,
                includeHourlyStat: includeHourlyStat);
        }

        [HttpGet("{userId}")]
        public ActionResult<ExtendedUser> GetForumStatistics([FromRoute] string userId,
            [FromQuery] bool includeHourlyStat = false,
            [FromQuery] bool includeForumActivity = false,
            [FromQuery] bool includeBenchmarkHistory = false,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest")

        {
            var result = _mongoDao.FindUser(userId);
            if (result == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(
                ExtendedUser.FromMongoObject(result, ianaTimeZoneId, includeHourlyStat,
                    includeForumActivity, includeBenchmarkHistory));
        }

        [HttpGet("{userId}/metrics")]
        public ActionResult<ActivityMetrics> GetUserMetrics([FromRoute] string userId,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest")

        {
            var result = _mongoDao.FindUser(userId);
            if (result == null)
            {
                return new NotFoundResult();
            }

            ExtendedUser extendedUser = ExtendedUser.FromMongoObject(result, ianaTimeZoneId, includeHourlyStat: true);
            return new OkObjectResult(extendedUser.CalculateActivityMetrics());
        }


        [HttpPut("{userId}/block")]
        public async Task<ActionResult<ExtendedUser>> BlockUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.BlockUserAsync(userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/unblock")]
        public async Task<ActionResult<ExtendedUser>> UnblockUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.UnblockUserAsync(userId);
            return MapToObject(result);
        }

        [HttpPut("{userId}/flagbot")]
        public async Task<ActionResult<ExtendedUser>> FlagbotUser([FromRoute] string userId,
            CancellationToken cancellationToken)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.FlagbotUserAsync(cancellationToken, userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/unflagbot")]
        public async Task<ActionResult<ExtendedUser>> UnflagbotUser([FromRoute] string userId,
            CancellationToken cancellationToken)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.UnflagbotUserAsync(cancellationToken, userId);
            return MapToObject(result);
        }

        [HttpGet("flagbotted")]
        public async Task<List<ExtendedUser>> GetFlagbottedUsers(CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetFlagbottedUsersAsync(cancellationToken);
            return result.Select(x => MapUserObject(x)).ToList();
        }

        [HttpPut("{userId}/label")]
        public async Task<ActionResult<ExtendedUser>> AddLabelToUser([FromRoute] string userId,
            [FromQuery] string label)
        {
            var result = await _mongoDao.AddLabelToUserAsync(userId, label);
            return MapToObject(result);
        }

        [HttpPut("{userId}/custom-name")]
        public async Task<ActionResult<ExtendedUser>> AddCustomNameToUser([FromRoute] string userId,
            [FromQuery] string customName)
        {
            var result = await _mongoDao.AddCustomNameToUserAsync(userId, customName);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/custom-name")]
        public async Task<ActionResult<ExtendedUser>> RemoveCustomNameFromUser([FromRoute] string userId)
        {
            var result = await _mongoDao.RemoveCustomNameFromUserAsync(userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/label")]
        public async Task<ActionResult<ExtendedUser>> RemoveLabelFromUser([FromRoute] string userId)
        {
            var result = await _mongoDao.RemoveLabelFromUserAsync(userId);
            return MapToObject(result);
        }

        [HttpPost("bulk-find-users")]
        public async Task<ActionResult<IEnumerable<ExtendedUser>>> BulkFindUsers(
            [FromBody] BulkUserInfoRequest bulkUserInfoRequest)
        {
            var result = await _mongoDao.BulkFindUsersAsync(bulkUserInfoRequest.UserIds.ToHashSet());
            return new OkObjectResult(result);
        }

        [HttpGet("bulk-find-users-sse")]
        public async Task BulkFindUsersSse(
            CancellationToken cancellationToken, [FromQuery] IEnumerable<string> u)
        {
            var cursor = await _mongoDao.BulkFindUsersCursoredAsync(u.ToHashSet());
            var response = _httpContextAccessor.HttpContext.Response;
            response.AddSseHeaders();
            await response.EventStream(cancellationToken, cursor, userData => userData);
        }


        [HttpGet("search-users")]
        public async Task<ActionResult<IEnumerable<ExtendedUser>>> SearchUsers(CancellationToken cancellationToken,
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

        [HttpGet("upsert-user/{userId}")]
        public async Task<ExtendedUserData> UpsertUser(CancellationToken cancellationToken,
            [FromRoute] string userId)
        {
            await _userService.UpsertUser(userId);
            return await _mongoDao.GetUserAsync(userId);
        }


        [HttpGet("labels/{label}")]
        public async Task<ActionResult<IEnumerable<ExtendedUser>>> GetProfilesUnderLabel(
            [FromRoute] string label,
            [FromQuery] string excludedUserId = null,
            [FromQuery] bool includeHourlyStat = false,
            [FromQuery] bool includeForumActivity = false,
            [FromQuery] bool includeBenchmarkHistory = false
        )
        {
            var result = await _mongoDao.GetUsersUnderLabelAsync(label.ToLowerInvariant());
            if (excludedUserId != null)
            {
                result = result.Where(x => x.UserId != excludedUserId);
            }

            return new OkObjectResult(result.Select(x => ExtendedUser.FromMongoObject(x,
                includeHourlyStat: includeHourlyStat, includeForumActivity: includeForumActivity,
                includeBenchmarkHistory: includeBenchmarkHistory)));
        }

        [HttpGet("check-outdated")]
        public async void CheckOutdated()
        {
            await _userService.CheckOutdatedUsers();
        }

        [HttpPost("bulk-fetch-activities")]
        public async Task<ActionResult<IEnumerable<UserForumAcivity>>> BulkFetchUserActivities(
            [FromBody] BulkUserInfoRequest bulkUserInfoRequest)
        {
            var result = await _mongoDao.BulkFetchUserForumActivitiesAsync(bulkUserInfoRequest.UserIds.ToHashSet());
            return new OkObjectResult(result);
        }

        [HttpGet("recent-user-activity")]
        public async Task<List<RecentUserActivity>> GetRecentUserActivity(CancellationToken cancellationToken)
        {
            var comments = await _mongoDao.GetRecentCommentsAsync(cancellationToken);
            return comments.GetRecentAciivityEntries();
        }

        [HttpGet("search-users-cache")]
        public List<ExtendedUserData> SearchUsersCache([FromQuery] string keyword, [FromQuery] int limit = 10)
        {
            var results = _userService.SearchUsers(keyword?.ToLowerInvariant() ?? "");

            return results.Select(async userId => await _mongoDao.GetUserAsync(userId))
                .Select(r => r.Result)
                .OrderByDescending(r => r.LastSeen)
                .Take(limit)
                .ToList();
        }
    }
}