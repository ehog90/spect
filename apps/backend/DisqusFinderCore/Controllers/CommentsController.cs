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
    }
}