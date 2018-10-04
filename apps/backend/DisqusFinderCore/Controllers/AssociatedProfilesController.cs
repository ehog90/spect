using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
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
        
        [HttpGet("{userId}")]
        public ActionResult<AssociatedProfile> GetAssociatedProfile([FromRoute] string userId)
        {
            var data = _mongoDao.GetAssociatedProfilesFor(userId);
            return new OkObjectResult(data);
        }

        [HttpPut("{targetUserId}")]
        public void AddAssociatedProfile([FromRoute] string targetUserId,
            [FromQuery] string userId)
        {
            if (userId != null)
            {
                _mongoDao.AddAssociatedProfileFor(targetUserId, userId);
            }
        }

        [HttpDelete("{targetUserId}")]
        public void RemoveAssociatedProfile([FromRoute] string targetUserId,
            [FromQuery] string userId)
        {
            _mongoDao.RemoveAssociatedProfileFor(targetUserId, userId);
        }
    }
}