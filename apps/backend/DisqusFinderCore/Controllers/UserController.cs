using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json;
using Newtonsoft.Json.Serialization;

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

        [HttpPut("{userId}/watch")]
        public async Task<ActionResult<ExtendedUser>> WatchUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.WatchUser(userId);
            _userService.UpdateWatchedUsersAsync();
            return MapToObject(result);
        }

        [HttpDelete("{userId}/unwatch")]
        public async Task<ActionResult<ExtendedUser>> UnwatchUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.UnwatchUser(userId);
            _userService.UpdateWatchedUsersAsync();
            return MapToObject(result);
        }


        [HttpPut("{userId}/block")]
        public async Task<ActionResult<ExtendedUser>> BlockUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.BlockUser(userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/unblock")]
        public async Task<ActionResult<ExtendedUser>> UnblockUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.UnblockUser(userId);
            return MapToObject(result);
        }

        [HttpPut("{userId}/label")]
        public async Task<ActionResult<ExtendedUser>> AddLabelToUser([FromRoute] string userId,
            [FromQuery] string label)
        {
            var result = await _mongoDao.AddLabelToUser(userId, label);
            return MapToObject(result);
        }

        [HttpPut("{userId}/custom-name")]
        public async Task<ActionResult<ExtendedUser>> AddCustomNameToUser([FromRoute] string userId,
            [FromQuery] string customName)
        {
            var result = await _mongoDao.AddCustomNameToUser(userId, customName);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/custom-name")]
        public async Task<ActionResult<ExtendedUser>> RemoveCustomNameFromUser([FromRoute] string userId)
        {
            var result = await _mongoDao.RemoveCustomNameFromUser(userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/label")]
        public async Task<ActionResult<ExtendedUser>> RemoveLabelFromUser([FromRoute] string userId)
        {
            var result = await _mongoDao.RemoveLabelFromUser(userId);
            return MapToObject(result);
        }

        [HttpPost("bulk-find-users")]
        public async Task<ActionResult<IEnumerable<ExtendedUser>>> BulkFindUsers(
            [FromBody] BulkUserInfoRequest bulkUserInfoRequest)
        {
            var result = await _mongoDao.BulkFindUsers(bulkUserInfoRequest.UserIds.ToHashSet());
            return new OkObjectResult(result);
        }

        [HttpGet("bulk-find-users-sse")]
        public async Task BulkFindUsersSse(
            [FromQuery] IEnumerable<string> u)
        {
            var cursor = await _mongoDao.BulkFindUsersCursored(u.ToHashSet());
            var response = _httpContextAccessor.HttpContext.Response;
            response.Headers.Add("Content-Type", "text/event-stream");
            while (await cursor.MoveNextAsync())
            {
                var cursorBatch = cursor.Current;
                foreach (var userData in cursorBatch)
                {
                    await response.WriteAsync("data:" + JsonConvert.SerializeObject(userData,
                                                  new JsonSerializerSettings
                                                  {
                                                      ContractResolver =
                                                          new CamelCasePropertyNamesContractResolver()
                                                  }) + "\n\n");
                    response.Body.Flush();
                }
            }
        }


        [HttpGet("search-users")]
        public async Task<ActionResult<IEnumerable<ExtendedUser>>> SearchUsers(
            [FromQuery] string keyword, [FromQuery] int limit = 100)
        {
            limit = limit.ValidateBetween(0, 100);
            var results = await _mongoDao.SearchUsers(keyword);
            return new OkObjectResult(results.Take(limit)
                .OrderBy(x => Math.Abs(keyword.Length - x.LastKnownNames.DisplayName.Length))
                .ThenByDescending(x => x.LastSeen));
        }

        [HttpGet("search-users-cache")]
        public ActionResult<IEnumerable<BasicUserData>> SearchUsersFromCache(
            [FromQuery] string keyword, [FromQuery] int limit = 100)
        {
            limit = limit.ValidateBetween(0, 100);
            if (_userService.UsersCache == null || _userService.UsersCache.Count == 0)
            {
                return new NoContentResult();
            }

            return new OkObjectResult(_userService.UsersCache.SearchUsers(keyword, limit));
        }

        [HttpGet("all-watched")]
        public ActionResult<IEnumerable<ExtendedUser>> GetWatchedUsers()
        {
            var result = _mongoDao.GetWatchedUsers();
            return new OkObjectResult(result);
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
            var result = await _mongoDao.GetUsersUnderLabel(label.ToLowerInvariant());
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
            var result = await _mongoDao.BulkFetchUserForumActivities(bulkUserInfoRequest.UserIds.ToHashSet());
            return new OkObjectResult(result);
        }
    }
}