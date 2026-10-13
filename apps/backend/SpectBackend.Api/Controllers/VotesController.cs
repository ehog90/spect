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

        /// <summary>
        /// Returns the upvotes/downvotes received and given by a single user over a trailing window.
        /// </summary>
        /// <param name="userId">Disqus user id to summarise.</param>
        /// <param name="daysBack">Size of the trailing window in days (defaults to 7).</param>
        [HttpGet("user-summary")]
        public async Task<UserVoteSummary> GetUserVoteSummary(CancellationToken cancellationToken,
            [FromQuery] string userId, [FromQuery] int daysBack = 7)
        {
            return await _mongoDao.GetUserVoteSummaryAsync(cancellationToken, userId, TimeSpan.FromDays(daysBack));
        }

        /// <summary>
        /// Returns every engagement relation (votes voter → author, and replies replier → parent author)
        /// between users in a forum over a trailing window.
        /// </summary>
        /// <param name="forumId">Forum to summarise.</param>
        /// <param name="daysBack">Size of the trailing window in days (defaults to 7).</param>
        [HttpGet("forum-relations")]
        public async Task<ForumEngagementRelations> GetForumEngagementRelations(CancellationToken cancellationToken,
            [FromQuery] string forumId, [FromQuery] int daysBack = 7)
        {
            return await _mongoDao.GetForumEngagementRelationsAsync(cancellationToken, forumId,
                TimeSpan.FromDays(daysBack));
        }
    }
}