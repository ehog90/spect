using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Enums;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/comments")]
    public class CommentsController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public CommentsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("search/{where}")]
        public async Task<ActionResult<IEnumerable<Comment>>> SearchComments([FromRoute] CommentsDataSource where,
            [FromQuery] string searchString, [FromQuery] DateTime? from = null, [FromQuery] DateTime? to = null,
            int limit = 100)
        {
            var result = await _mongoDao.SearchCommentsIn(where,
                searchString.ToSearchCriteria(), from, to, limit);
            return new OkObjectResult(result);
        }

        [HttpGet("recent")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetRecentComments([FromQuery] int lastSec = 60)
        {
            lastSec = lastSec > 60 ? 60 : lastSec < 0 ? 60 : lastSec;
            var result = await _mongoDao.QueryAllComments(TimeSpan.FromSeconds(lastSec));
            return new OkObjectResult(result);
        }
    }
}