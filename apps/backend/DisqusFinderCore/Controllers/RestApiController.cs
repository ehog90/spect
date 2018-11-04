using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api")]
    [Obsolete]
    public class RestApiController : ControllerBase
    {
        private readonly IMongoDAO _mongoDao;

        public RestApiController(IMongoDAO mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("last-regorings")]
        public IEnumerable<Comment> GetLastRegorings([FromQuery] long days = 14, [FromQuery] string forumId = null,
            [FromQuery] int limit = 0, [FromQuery] int offset = 0)
        {
            var timeSpan = TimeSpan.FromDays(days);
            return _mongoDao.GetLatestRegorings(timeSpan, forumId, limit, offset);
        }

        [HttpGet("last-regorings/{userId}")]
        public IEnumerable<Comment> GetRegoringsByUserId([FromRoute] string userId)
        {
            return _mongoDao.GetRegoringsByUser(userId);
        }

        [HttpGet("watched-user-comments/{userId}")]
        public async Task<IEnumerable<Comment>> GetLastUserComments([FromRoute] string userId, [FromQuery] int limit = 100,
            [FromQuery] int offset = 0)
        {
            return await _mongoDao.GetCommentsFromWatchedUserCursor(userId, limit, offset);
        }

        [HttpGet("own-comments")]
        public IEnumerable<Comment> GetOwnComments()
        {
            return _mongoDao.GetOwnComments();
        }

        [HttpGet("pastes")]
        public IEnumerable<CommentWithPastes> GetPastes([FromQuery] int limit = 100)
        {
            return _mongoDao.GetPastes(limit);
        }

        [HttpDelete("watched-entities")]
        public void DeleteEntity([FromQuery] string entityId)
        {
            if (entityId == OwnIds.REGOR_ID)
            {
                return;
            }

            _mongoDao.DeleteEntity(entityId);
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