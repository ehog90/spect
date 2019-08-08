using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/threads")]
    public class ThreadsController
    {
        private readonly IMongoDao _mongoDao;

        public ThreadsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("search")]
        public async Task<ActionResult<IEnumerable<SavedThread>>> SearchThreads([FromQuery] string searchString,
            [FromQuery] int limit = 100)
        {
            var result = await _mongoDao.SearchThreadAsync(searchString, limit);
            return new OkObjectResult(result);
        }

        [HttpGet("get-chronology/{threadId}")]
        public async Task<ActionResult<List<CommentChronology>>> GetChronology([FromRoute] string threadId)
        {
            var result = await _mongoDao.GetThreadAsync(threadId);
            if (result == null)
            {
                return new NotFoundResult();
            }

            var comments = await _mongoDao.GetCommentsForThreadAsync(threadId);
            return CommentChronology.InitTree(comments);
        }
    }
}