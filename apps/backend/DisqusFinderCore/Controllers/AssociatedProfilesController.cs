using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using DisqusFinderCore.Swagger;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/associated-profiles")]
    public class AssociatedProfilesController : Controller
    {
        private IMongoDAO _mongoDao;

        public AssociatedProfilesController(IMongoDAO mongoDao)
        {
            _mongoDao = mongoDao;
        }
        
        [SwaggerMeta("getAssociatedProfile")]
        [HttpGet("{userId}")]
        public ActionResult<AssociatedProfile> GetAssociatedProfile([FromRoute] string userId)
        {
            var data = _mongoDao.GetAssociatedProfilesFor(userId);
            return new OkObjectResult(data);
        }

        [SwaggerMeta("addAssociatedProfile")]
        [HttpPut("{targetUserId}")]
        public void AddAssociatedProfile([FromRoute] string targetUserId,
            [FromQuery] string userId)
        {
            if (userId != null)
            {
                _mongoDao.AddAssociatedProfileFor(targetUserId, userId);
            }
        }

        [SwaggerMeta("removeAssociatedProfile")]
        [HttpDelete("{targetUserId}")]
        public void RemoveAssociatedProfile([FromRoute] string targetUserId,
            [FromQuery] string userId)
        {
            _mongoDao.RemoveAssociatedProfileFor(targetUserId, userId);
        }
    }
}