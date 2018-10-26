using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/watched-entities")]
    public class WatchedUsersController : Controller
    {
        private readonly IMongoDAO _mongoDao;
        private readonly IDisqusEnricher _disqusEnricher;

        public WatchedUsersController(IMongoDAO mongoDao, IDisqusEnricher disqusEnricher)
        {
            _mongoDao = mongoDao;
            _disqusEnricher = disqusEnricher;
        }
        
        [HttpPost("")]
        public async void AddNewEntity([FromBody] WatchedEntity entity)
        {
            
            _mongoDao.AddNewEntity(entity);
            var userStatus = await _disqusEnricher.GetStatusForUser(entity.EntityId);
            _mongoDao.SetUserMeta(entity.EntityId, userStatus.Item1, userStatus.Item2);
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