using System;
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

        public HeatmapController(IEnrichedDataService enrichedDataService)
        {
            _enrichedDataService = enrichedDataService;
        }

        [HttpGet("user/{userId}")]
        public async Task<ActionResult<UserActivity>> GetUserActivityForHeatmap([FromRoute] string userId,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest")
        {
            var data = await _enrichedDataService.GetActivityForUser(userId, ianaTimeZoneId);
            return new OkObjectResult(data);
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