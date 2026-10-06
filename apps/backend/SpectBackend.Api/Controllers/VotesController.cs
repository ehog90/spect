using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/votes")]
    public class VotesController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public VotesController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


        [HttpGet("most-upvoted")]
        public async Task<List<Comment>> GetVoteStatisticsForComment(CancellationToken cancellationToken,
            [FromQuery] int hours = 24, [FromQuery] int limit = 100)
        {
            return await _mongoDao.GetMostUpvotedCommentsAsync(cancellationToken, TimeSpan.FromHours(hours), limit);
        }
        
        [HttpGet("top-trolls")]
        public async Task<List<TrollInformation>> GetTopTrolls(CancellationToken cancellationToken,
            [FromQuery] int hours = 6)
        {
            return await _mongoDao.GetTopTrollsAsync(cancellationToken, TimeSpan.FromHours(hours));
        }
    }
}