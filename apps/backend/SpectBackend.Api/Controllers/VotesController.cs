using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Provides vote statistics, troll rankings, user vote summaries, engagement relations, and vote timelines.</summary>
    [Route("/api/votes")]
    public class VotesController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public VotesController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


        /// <summary>Returns the most-upvoted comments across all forums over the trailing window.</summary>
        /// <param name="hours">Trailing window in hours (default 24).</param>
        /// <param name="limit">Maximum number of results (default 100).</param>
        [HttpGet("most-upvoted")]
        public async Task<List<Comment>> GetVoteStatisticsForComment(CancellationToken cancellationToken,
            [FromQuery] int hours = 24, [FromQuery] int limit = 100)
        {
            return await _mongoDao.GetMostUpvotedCommentsAsync(cancellationToken, TimeSpan.FromHours(hours), limit);
        }
        
        /// <summary>Returns users ranked by the number of downvotes their comments received over the trailing window.</summary>
        /// <param name="hours">Trailing window in hours (default 6).</param>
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

        /// <summary>
        /// Returns a merged, time-ordered stream of vote and comment events over a trailing window, so a
        /// client can replay activity along an elapsed-time slider. Votes are unique per (comment, user)
        /// and retracted votes are absent (see <see cref="IMongoDao.AppendVoteAsync"/>).
        /// </summary>
        /// <param name="forumId">Optional forum to scope to; omit for all forums.</param>
        /// <param name="minutes">Size of the trailing window in minutes (defaults to 1440 = 24h).</param>
        [HttpGet("timeline")]
        public async Task<VoteTimeline> GetVoteTimeline(CancellationToken cancellationToken,
            [FromQuery] string forumId = null, [FromQuery] int minutes = 1440)
        {
            return await _mongoDao.GetVoteTimelineAsync(cancellationToken, forumId,
                TimeSpan.FromMinutes(minutes));
        }
    }
}