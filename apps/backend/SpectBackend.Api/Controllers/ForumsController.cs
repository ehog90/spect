using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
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
        public async Task<IEnumerable<WatchedForum>> GetAllWatchedForums(CancellationToken cancellationToken)
        {
            return await _mongoDao.GetAllWatchedForumsAsync(cancellationToken);
        }

        [HttpGet("{disqusId}")]
        public async Task<ActionResult<WatchedForum>> GetWatchedForum([FromRoute] string disqusId,
            CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetWatchedForumAsync(disqusId, cancellationToken);
            if (result == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(result);
        }

        [HttpPut("")]
        public async Task UpsertWatchedForum([FromBody] WatchedForum watchedForum)
        {
            await _mongoDao.UpsertWatchedForumAsync(watchedForum);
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