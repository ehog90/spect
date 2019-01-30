using System;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/heatmap")]
    public class HeatmapController : Controller
    {
        private IEnrichedDataService _enrichedDataService;
        private IMongoDao _mongoDao;

        public HeatmapController(IEnrichedDataService enrichedDataService, IMongoDao mongoDao)
        {
            _enrichedDataService = enrichedDataService;
            _mongoDao = mongoDao;
        }


        [HttpGet("user/{userId}")]
        public ActionResult<UserActivity> GetUserActivityForHeatmap([FromRoute] string userId,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest")
        {
            var data = _enrichedDataService.GetActivityForUserFromUsersData(userId, ianaTimeZoneId);
            return new OkObjectResult(data);
        }

        [HttpGet("label/{label}")]
        public async Task<ActionResult<UserActivity>> GetUserActivityForLabel([FromRoute] string label,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest")
        {
            var usersUnderLabel = (await _mongoDao.GetUsersUnderLabel(label)).ToList();
            UserActivity userActivity = null;
            if (usersUnderLabel.Any())
            {
                foreach (var fullExtendedUserData in usersUnderLabel)
                {
                    var user = ExtendedUser.FromMongoObject(fullExtendedUserData, ianaTimeZoneId, true);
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
            [FromRoute] long epoch, [FromQuery] string ianaTimeZoneId = "Europe/Budapest",
            [FromQuery] string forumId = null)
        {
            TimeSpan time = TimeSpan.FromMilliseconds(epoch);
            DateTime date = new DateTime(1970, 1, 1) + time;
            Console.WriteLine(date);
            var data = await _enrichedDataService.GetCommentsForUserAndHour(userId, date, ianaTimeZoneId, forumId);
            return new OkObjectResult(data);
        }
    }
}