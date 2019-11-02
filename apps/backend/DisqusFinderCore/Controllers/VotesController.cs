using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/votes")]
    public class VotesController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public VotesController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


        [HttpGet("{commentDisqusId}")]
        public async Task<SavedVote> GetVoteStatisticsForComment([FromRoute] string commentDisqusId)
        {
            return await _mongoDao.GetVoteStatisticsForCommentAsync(commentDisqusId);
        }
        
    }
}