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

        [Obsolete]
        [HttpGet("watched-user-comments/{userId}")]
        public async Task<IEnumerable<Comment>> GetLastUserComments([FromRoute] string userId,
            [FromQuery] int limit = 100,
            [FromQuery] int offset = 0)
        {
            return await _mongoDao.GetCommentsFromWatchedUserCursorAsync(userId, limit, offset);
        }

        [HttpGet("own-comments")]
        public async Task<List<Comment>> GetOwnComments(CancellationToken cancellationToken)
        {
            return await _mongoDao.GetOwnCommentsAsync(cancellationToken);
        }

        [HttpGet("pastes")]
        public async Task<IEnumerable<CommentWithPastes>> GetPastes([FromQuery] int limit = 100)
        {
            return await _mongoDao.GetPastesAsync(limit);
        }

        [HttpGet("saved-comments/watch-rule/{slug}")]
        public IEnumerable<Comment> GetSavedCommentsForWatchRule([FromRoute] string slug,
            [FromQuery] int days = 14, [FromQuery] int limit = 200)
        {
            var timeSpan = TimeSpan.FromDays(days);
            return _mongoDao.GetCommentsForWatchRule(slug, timeSpan, limit);
        }

        [HttpGet("recent-active-users")]
        public IEnumerable<RecentActiveEntry> RecentActiveUsers()
        {
            return _mongoDao.GetRecentActiveUsers();
        }
    }
}