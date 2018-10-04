using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/watched-entities")]
    public class WatchedUsersController : Controller
    {
        private IMongoDAO _mongoDao;

        public WatchedUsersController(IMongoDAO mongoDao)
        {
            _mongoDao = mongoDao;
        }
        
        [HttpPost("")]
        public void AddNewEntity([FromBody] WatchedEntity entity)
        {
            _mongoDao.AddNewEntity(entity);
        }
        
        [HttpGet("")]
        public IEnumerable<WatchedEntity> GetWatchedEntities([FromQuery] EntityType type)
        {
            return _mongoDao.GetWatchedEntities(type);
        }

        [HttpGet("{entityId}")]
        public ActionResult<WatchedEntity> GetWatchedEntity([FromQuery] EntityType type, [FromRoute] string entityId)
        {
            var entity = _mongoDao.GetWatchedEntity(type, entityId);
            if (entity != null) return new OkObjectResult(entity);

            return new NotFoundResult();
        }
       
    }
}