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


        [HttpGet("user/{userId}")]
        public async Task<ActionResult<UserActivity>> GetUserActivityForHeatmap([FromRoute] string userId,
            CancellationToken cancellationToken, [FromQuery] string ianaTimeZoneId = "Europe/Budapest")
        {
            var data = await _dataEnricher.GetActivityForUserFromUsersDataAsync(userId, ianaTimeZoneId,
                cancellationToken);
            return new OkObjectResult(data);
        }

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