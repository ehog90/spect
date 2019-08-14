using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/watched-forums")]
    public class ForumsController : Controller
    {
        private IMongoDao _mongoDao;

        public ForumsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("")]
        public async Task<IEnumerable<WatchedForum>> GetAllWatchedForums()
        {
            return await _mongoDao.GetAllWatchedForumsAsync();
        }

        [HttpGet("{disqusId}")]
        public async Task<ActionResult<WatchedForum>> GetWatchedForum([FromRoute] string disqusId)
        {
            var result = await _mongoDao.GetWatchedForumAsync(disqusId);
            if (result == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(result);
        }

        [HttpPut("")]
        public async Task AddOrModifyWatchedForum([FromBody] WatchedForum watchedForum)
        {
            await _mongoDao.AddOrModifyWatchedForumAsync(watchedForum);
        }

        [HttpDelete("{disqusId}")]
        public async Task DeleteWatchedForum([FromRoute] string disqusId)
        {
            await _mongoDao.DeleteWatchedForumAsync(disqusId);
        }

        [HttpPut("{disqusId}/activation")]
        public async Task ActivateWatchedForum([FromRoute] string disqusId)
        {
            await _mongoDao.ActivateWatchedForumAsync(disqusId);
        }

        [HttpDelete("{disqusId}/activation")]
        public async Task DeactivateWatchedForum([FromRoute] string disqusId)
        {
            await _mongoDao.DeactivateWatchedForumAsync(disqusId);
        }
    }
}