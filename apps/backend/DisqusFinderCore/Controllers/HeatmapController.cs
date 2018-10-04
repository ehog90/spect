using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    
    [Route("/api/user-activity-heatmap")]
    public class HeatmapController : Controller
    {
        private IEnrichedDataService _enrichedDataService;

        public HeatmapController(IEnrichedDataService enrichedDataService)
        {
            _enrichedDataService = enrichedDataService;
        }
        
        [HttpGet("{userId}")]
        public ActionResult<UserActivity> GetUserActivityForHeatmap([FromRoute] string userId,
            [FromQuery] string ianaTimeZoneId = "Europe/Budapest")
        {
            var data = _enrichedDataService.GetActivityForUser(userId, ianaTimeZoneId);
            return new OkObjectResult(data);
        }
    }
}