using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/watched-forums")]
    public class ForumsController : Controller
    {

        private IMongoDAO _mongoDao;

        public ForumsController(IMongoDAO mongoDao)
        {
            _mongoDao = mongoDao;
        }
        
        [HttpGet("")]
        public IEnumerable<WatchedForum> GetAllWatchedForums()
        {
            return _mongoDao.GetAllWatchedForums();
        }

        [HttpGet("{disqusId}")]
        public ActionResult<WatchedForum> GetWatchedForum([FromRoute] string disqusId)
        {
            var result = _mongoDao.GetWatchedForum(disqusId);
            if (result == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(result);
        }

        [HttpPut("")]
        public void AddOrModifyWatchedForum([FromBody] WatchedForum watchedForum)
        {
            _mongoDao.AddOrModifyWatchedForum(watchedForum);
        }

        [HttpDelete("{disqusId}")]
        public void DeleteWatchedForum([FromRoute] string disqusId)
        {
            _mongoDao.DeleteWatchedForum(disqusId);
        }
    }
}