using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Provides hourly activity data suitable for rendering user and label heatmaps.</summary>
    [Route("/api/heatmap")]
    public class HeatmapController : Controller
    {
        private IDataEnricher _dataEnricher;
        private IMongoDao _mongoDao;

        public HeatmapController(IDataEnricher dataEnricher, IMongoDao mongoDao)
        {
            _dataEnricher = dataEnricher;
            _mongoDao = mongoDao;
        }


        /// <summary>Returns hour-of-week activity data for a single user, suitable for rendering a calendar heatmap.</summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="ianaTimeZoneId">IANA timezone used to localise activity hours (default <c>Europe/Budapest</c>).</param>
        [HttpGet("user/{userId}")]
        public async Task<ActionResult<UserActivity>> GetUserActivityForHeatmap([FromRoute] string userId,
            CancellationToken cancellationToken, [FromQuery] string ianaTimeZoneId = "Europe/Budapest")
        {
            var data = await _dataEnricher.GetActivityForUserFromUsersDataAsync(userId, ianaTimeZoneId,
                cancellationToken);
            return new OkObjectResult(data);
        }

        /// <summary>Returns merged hour-of-week activity data for all users sharing a label.</summary>
        /// <param name="label">Label name used to group users.</param>
        /// <param name="ianaTimeZoneId">IANA timezone used to localise activity hours (default <c>Europe/Budapest</c>).</param>
        /// <returns>200 with merged activity; 404 if no users carry the label.</returns>
        [HttpGet("label/{label}")]
        public async Task<ActionResult<UserActivity>> GetUserActivityForLabel([FromRoute] string label,
            CancellationToken cancellationToken, [FromQuery] string ianaTimeZoneId = "Europe/Budapest")
        {
            var usersUnderLabel = (await _mongoDao.GetUsersUnderLabelAsync(label, cancellationToken)).ToList();
            UserActivity userActivity = null;
            if (usersUnderLabel.Any())
            {
                foreach (var fullExtendedUserData in usersUnderLabel)
                {
                    var user = Entities.Intermediate.User.FromMongoObject(fullExtendedUserData, ianaTimeZoneId, true);
                    if (userActivity == null)
                    {
                        userActivity = user.HourlyStatistics;
                    }
                    else
                    {
                        userActivity.MergeWith(user.HourlyStatistics);
                    }
                }

                return new OkObjectResult(userActivity);
            }

            return new NotFoundResult();
        }

        /// <summary>Returns the individual comments a user posted during a specific UTC hour, identified by an epoch timestamp.</summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="epoch">Unix timestamp in milliseconds identifying the start of the hour.</param>
        /// <param name="ianaTimeZoneId">IANA timezone used for display (default <c>Europe/Budapest</c>).</param>
        /// <param name="forumId">Optional forum filter.</param>
        [HttpGet("user/{userId}/comments/{epoch}")]
        public async Task<ActionResult<UserActivity>> GetUserCommentsForHour([FromRoute] string userId,
            [FromRoute] long epoch, CancellationToken cancellationToken,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest",
            [FromQuery] string forumId = null)
        {
            TimeSpan time = TimeSpan.FromMilliseconds(epoch);
            DateTime date = new DateTime(1970, 1, 1) + time;
            var data = await _dataEnricher.GetCommentsForUserAndHour(new HashSet<string> {userId}, date, ianaTimeZoneId,
                forumId, cancellationToken);
            return new OkObjectResult(data);
        }

        /// <summary>Returns the comments posted by all users under a label during a specific UTC hour.</summary>
        /// <param name="label">Label name used to group users.</param>
        /// <param name="epoch">Unix timestamp in milliseconds identifying the start of the hour.</param>
        /// <param name="ianaTimeZoneId">IANA timezone used for display (default <c>Europe/Budapest</c>).</param>
        /// <param name="forumId">Optional forum filter.</param>
        [HttpGet("label/{label}/comments/{epoch}")]
        public async Task<ActionResult<UserActivity>> GetLabelledUsersCommentsForHour([FromRoute] string label,
            [FromRoute] long epoch, CancellationToken cancellationToken,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest",
            [FromQuery] string forumId = null)
        {
            TimeSpan time = TimeSpan.FromMilliseconds(epoch);
            DateTime date = new DateTime(1970, 1, 1) + time;
            var users = (await _mongoDao.GetUsersUnderLabelAsync(label, cancellationToken)).Select(x => x.UserId).ToHashSet();
            var data = await _dataEnricher.GetCommentsForUserAndHour(users, date, ianaTimeZoneId,
                forumId, cancellationToken);
            return new OkObjectResult(data);
        }
    }
}