using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api")]
    public class RestApiController : ControllerBase
    {
        private readonly IMongoDao _mongoDao;

        public RestApiController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("last-regorings")]
        public async Task<IEnumerable<Comment>> GetLastRegorings(CancellationToken cancellationToken,
            [FromQuery] long days = 14, [FromQuery] string forumId = null,
            [FromQuery] int limit = 0, [FromQuery] int offset = 0)
        {
            var timeSpan = TimeSpan.FromDays(days);
            return await _mongoDao.GetLatestRegoringsAsync(cancellationToken, timeSpan, forumId, limit, offset);
        }

        [HttpGet("last-regorings/{userId}")]
        public async Task<List<Comment>> GetRegoringsByUserId(CancellationToken cancellationToken,
            [FromRoute] string userId)
        {
            return await _mongoDao.GetRegoringsByUserAsync(cancellationToken, userId);
        }

        [HttpGet("own-comments")]
        public async Task<List<Comment>> GetOwnComments(CancellationToken cancellationToken)
        {
            return await _mongoDao.GetOwnCommentsAsync(cancellationToken);
        }

        [HttpGet("pastes")]
        public async Task<IEnumerable<CommentWithPastes>> GetPastes(CancellationToken cancellationToken,
            [FromQuery] int limit = 100)
        {
            return await _mongoDao.GetPastesAsync(cancellationToken, limit);
        }

        [HttpGet("saved-comments/watch-rule/{slug}")]
        public async Task<List<CommentWithMatch>> GetSavedCommentsForWatchRule(CancellationToken cancellationToken,
            [FromRoute] string slug,
            [FromQuery] int days = 14, [FromQuery] int limit = 200)
        {
            var timeSpan = TimeSpan.FromDays(days);
            return await _mongoDao.GetCommentsForWatchRuleAsync(cancellationToken, slug, timeSpan, limit);
        }

        [HttpGet("recent-active-users")]
        public async Task<List<RecentActiveEntry>> RecentActiveUsers(CancellationToken cancellationToken)
        {
            return await _mongoDao.GetRecentActiveUsersAsync(cancellationToken);
        }
    }
}