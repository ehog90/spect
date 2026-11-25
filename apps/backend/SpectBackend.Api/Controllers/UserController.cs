using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using System.Net.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using SpectBackend.Constants;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Controllers
{
    [Route("/api/users")]
    public class UserController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IUserWorkerClient _userWorker;

        public UserController(IMongoDao mongoDao, IUserWorkerClient userWorker)
        {
            _mongoDao = mongoDao;
            _userWorker = userWorker;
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
        public async Task<IActionResult> FlagbotUser([FromRoute] string userId,
            CancellationToken cancellationToken)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't set flagbot for own profile");
            }

            using var response = await _userWorker.SendAsync(HttpMethod.Put,
                $"users/{Uri.EscapeDataString(userId)}/flagbot", cancellationToken);
            return await response.ToActionResultAsync(cancellationToken);
        }

        [HttpDelete("{userId}/unflagbot")]
        public async Task<IActionResult> UnflagbotUser([FromRoute] string userId,
            CancellationToken cancellationToken)
        {
            if (userId == OwnIds.REGOR_ID)
            {
                return BadRequest("Can't unset flagbot for own profile");
            }

            using var response = await _userWorker.SendAsync(HttpMethod.Delete,
                $"users/{Uri.EscapeDataString(userId)}/unflagbot", cancellationToken);
            return await response.ToActionResultAsync(cancellationToken);
        }

        [HttpGet("flagbotted")]
        public async Task<IActionResult> GetFlagbottedUsers(CancellationToken cancellationToken)
        {
            using var response = await _userWorker.SendAsync(HttpMethod.Get, "users/flagbotted", cancellationToken);
            return await response.ToActionResultAsync(cancellationToken);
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