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
    /// <summary>Provides user profile data and flagbot moderation controls.</summary>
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

        /// <summary>Returns enriched user data for a single Disqus user.</summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="includeHourlyStat">When <c>true</c>, includes hour-of-week activity statistics.</param>
        /// <param name="includeForumActivity">When <c>true</c>, includes per-forum activity breakdown.</param>
        /// <param name="includeBenchmarkHistory">When <c>true</c>, includes historical benchmark data.</param>
        /// <param name="ianaTimeZoneId">IANA timezone for activity localisation (default <c>Europe/Budapest</c>).</param>
        /// <returns>200 with the user; 404 if not found.</returns>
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

        /// <summary>Flags a user as a bot suspect in the user worker service.</summary>
        /// <param name="userId">Disqus user ID to flag.</param>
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

        /// <summary>Removes the bot-suspect flag for a user.</summary>
        /// <param name="userId">Disqus user ID to unflag.</param>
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

        /// <summary>Returns all users currently flagged as bot suspects.</summary>
        [HttpGet("flagbotted")]
        public async Task<IActionResult> GetFlagbottedUsers(CancellationToken cancellationToken)
        {
            using var response = await _userWorker.SendAsync(HttpMethod.Get, "users/flagbotted", cancellationToken);
            return await response.ToActionResultAsync(cancellationToken);
        }

        /// <summary>Returns per-forum activity summaries for a batch of users in a single request.</summary>
        [HttpPost("bulk-fetch-activities")]
        public async Task<ActionResult<IEnumerable<UserForumAcivity>>> BulkFetchUserActivities(
            [FromBody] BulkUserInfoRequest bulkUserInfoRequest, CancellationToken cancellationToken)
        {
            var result = await _mongoDao.BulkFetchUserForumActivitiesAsync(bulkUserInfoRequest.UserIds.ToHashSet(),
                cancellationToken);
            return new OkObjectResult(result);
        }

        /// <summary>Returns a compact list of recently active users derived from the latest ingested comments.</summary>
        /// <param name="forumId">Only this forum (Disqus forum ID); omit for all forums.</param>
        /// <param name="limit">At most this many users per forum (1-200); omit for all of them.</param>
        [HttpGet("recent-user-activity")]
        public async Task<List<RecentUserActivity>> GetRecentUserActivity(CancellationToken cancellationToken,
            [FromQuery] string forumId = null, [FromQuery] int? limit = null)
        {
            var comments = await _mongoDao.GetRecentCommentsAsync(cancellationToken);
            var activity = comments.GetRecentAciivityEntries();
            if (!string.IsNullOrWhiteSpace(forumId))
            {
                activity = activity
                    .Where(a => string.Equals(a.ForumId, forumId, StringComparison.OrdinalIgnoreCase))
                    .ToList();
            }

            if (limit is { } take)
            {
                foreach (var forum in activity)
                {
                    forum.Activity = forum.Activity.Take(Math.Clamp(take, 1, 200)).ToList();
                }
            }

            return activity;
        }
    }
}