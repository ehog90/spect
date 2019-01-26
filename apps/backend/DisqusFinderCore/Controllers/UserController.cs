using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/users")]
    public class UserController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IUserService _userService;

        public UserController(IMongoDao mongoDao, IUserService userService)
        {
            _mongoDao = mongoDao;
            _userService = userService;
        }

        private ActionResult<User> MapToObject(UserMongo result, bool includeForumActivity = false,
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

        [HttpGet("{userId}")]
        public ActionResult<User> GetForumStatistics([FromRoute] string userId,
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
                Entities.Intermediate.User.FromMongoObject(result, ianaTimeZoneId, includeHourlyStat,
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

            User user = Entities.Intermediate.User.FromMongoObject(result, ianaTimeZoneId, includeHourlyStat: true);
            return new OkObjectResult(user.CalculateActivityMetrics());
        }

        [HttpPut("{userId}/watch")]
        public async Task<ActionResult<User>> WatchUser([FromRoute] string userId)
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
        public async Task<ActionResult<User>> UnwatchUser([FromRoute] string userId)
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
        public async Task<ActionResult<User>> BlockUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.BlockUser(userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/unblock")]
        public async Task<ActionResult<User>> UnblockUser([FromRoute] string userId)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't change watch/block status for own profile");
            }

            var result = await _mongoDao.UnblockUser(userId);
            return MapToObject(result);
        }

        [HttpPut("{userId}/label")]
        public async Task<ActionResult<User>> AddLabelToUser([FromRoute] string userId, [FromQuery] string label)
        {
            var result = await _mongoDao.AddLabelToUser(userId, label);
            return MapToObject(result);
        }

        [HttpPut("{userId}/custom-name")]
        public async Task<ActionResult<User>> AddCustomNameToUser([FromRoute] string userId,
            [FromQuery] string customName)
        {
            var result = await _mongoDao.AddCustomNameToUser(userId, customName);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/custom-name")]
        public async Task<ActionResult<User>> RemoveCustomNameFromUser([FromRoute] string userId)
        {
            var result = await _mongoDao.RemoveCustomNameFromUser(userId);
            return MapToObject(result);
        }

        [HttpDelete("{userId}/label")]
        public async Task<ActionResult<User>> RemoveLabelFromUser([FromRoute] string userId)
        {
            var result = await _mongoDao.RemoveLabelFromUser(userId);
            return MapToObject(result);
        }

        [HttpPost("bulk-find-users")]
        public async Task<ActionResult<IEnumerable<User>>> BulkFindUsers(
            [FromBody] BulkUserInfoRequest bulkUserInfoRequest)
        {
            var result = await _mongoDao.BulkFindUsers(bulkUserInfoRequest.UserIds.ToHashSet());
            return new OkObjectResult(result);
        }

        [HttpGet("search-users")]
        public async Task<ActionResult<IEnumerable<User>>> SearchUsers(
            [FromQuery] string keyword)
        {
            var results = await _mongoDao.SearchUsers(keyword);
            return new OkObjectResult(results.Take(100)
                .OrderBy(x => Math.Abs(keyword.Length - x.LastKnownNames.DisplayName.Length))
                .ThenByDescending(x => x.LastSeen));
        }

        [HttpGet("all-watched")]
        public ActionResult<IEnumerable<User>> GetWatchedUsers()
        {
            var result = _mongoDao.GetWatchedUsers();
            return new OkObjectResult(result);
        }

        [HttpGet("labels/{label}")]
        public async Task<ActionResult<IEnumerable<User>>> GetProfilesUnderLabel(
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

            return new OkObjectResult(result.Select(x => Entities.Intermediate.User.FromMongoObject(x,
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