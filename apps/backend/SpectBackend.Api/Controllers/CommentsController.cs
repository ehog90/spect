using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Enums;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/comments")]
    public class CommentsController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IHttpContextAccessor _httpContextAccessor;

        public CommentsController(IMongoDao mongoDao, IHttpContextAccessor httpContextAccessor)
        {
            _mongoDao = mongoDao;
            _httpContextAccessor = httpContextAccessor;
        }

        [HttpGet("{commentId}")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentById([FromRoute] string commentId,
            CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetCommentAsync(commentId, cancellationToken);
            return new OkObjectResult(result);
        }


        [HttpGet("last-by-user/{userId}")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetLastCommentsForUser([FromRoute] string userId,
            CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetLastCommentsForUserAsync(userId, cancellationToken);
            return new OkObjectResult(result);
        }

        [HttpGet("last-by-user-sse/{userId}")]
        public async Task GetLastCommentsForUserSse(CancellationToken cancellationToken, [FromRoute] string userId,
            [FromQuery] int limit = 100)
        {
            var response = _httpContextAccessor?.HttpContext?.Response;
            var userIds = new HashSet<string> {userId};
            var texts = new List<string> {null};
            response.AddSseHeaders();
            await SearchComments(cancellationToken, response, CommentSearchTextContains.AND, userIds,
                new HashSet<string>(), texts, limit);
            await response?.Body.FlushAsync(cancellationToken)!;
        }

        [HttpGet("recent")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetRecentComments(CancellationToken cancellationToken,
            [FromQuery] int lastSec = 60)
        {
            lastSec = lastSec > 60 ? 60 : lastSec < 0 ? 60 : lastSec;
            var result = await _mongoDao.QueryAllCommentsAsync(cancellationToken, TimeSpan.FromSeconds(lastSec));
            return new OkObjectResult(result);
        }

        [HttpGet("search-v2-sse/{contains}")]
        public async Task SearchCommentsV2Sse(CancellationToken cancellationToken, [FromQuery] HashSet<string> userIds,
            [FromQuery] HashSet<string> forumIds,
            [FromQuery] List<string> texts,
            [FromQuery] int limit = 100, [FromQuery] int offset = 0,
            [FromRoute] CommentSearchTextContains contains = CommentSearchTextContains.AND)
        {
            var response = _httpContextAccessor.HttpContext?.Response;
            response.AddSseHeaders();
            await SearchComments(cancellationToken, response, contains,
                userIds, forumIds, texts, limit,
                offset);
            await response?.Body.FlushAsync(cancellationToken)!;
        }

        [HttpGet("last-regorings")]
        public async Task<IEnumerable<Comment>> GetLastRegorings(CancellationToken cancellationToken,
            [FromQuery] long days = 14, [FromQuery] string forumId = null,
            [FromQuery] int limit = 0, [FromQuery] int offset = 0)
        {
            var timeSpan = TimeSpan.FromDays(days);
            return await _mongoDao.GetLatestRegoringsAsync(cancellationToken, timeSpan, forumId, limit, offset);
        }

        [HttpGet("last-regorings/stream")]
        public async Task GetLastRegoringsStream(CancellationToken cancellationToken,
            [FromQuery] long days = 14, [FromQuery] string forumId = null,
            [FromQuery] int limit = 0, [FromQuery] int offset = 0)
        {
            var response = _httpContextAccessor.HttpContext?.Response;
            response.AddSseHeaders();
            var cursor = await _mongoDao.GetLatestRegoringsCursorAsync(cancellationToken,
                TimeSpan.FromDays(days), forumId, limit, offset);
            await response.EventStream(cancellationToken, cursor, comment => comment);
            await response?.Body.FlushAsync(cancellationToken)!;
        }

        [HttpGet("last-regorings/{userId}")]
        public async Task<List<Comment>> GetRegoringsByUserId(CancellationToken cancellationToken,
            [FromRoute] string userId)
        {
            return await _mongoDao.GetRegoringsByUserAsync(cancellationToken, userId);
        }

        [HttpGet("last-regorings/{userId}/stream")]
        public async Task GetRegoringsByUserIdStream(CancellationToken cancellationToken,
            [FromRoute] string userId)
        {
            var response = _httpContextAccessor.HttpContext?.Response;
            response.AddSseHeaders();
            var cursor = await _mongoDao.GetRegoringsByUserCursorAsync(cancellationToken, userId);
            await response.EventStream(cancellationToken, cursor, comment => comment);
            await response?.Body.FlushAsync(cancellationToken)!;
        }
        

        private async Task SearchComments(CancellationToken cancellationToken, HttpResponse response,
            CommentSearchTextContains contains,
            HashSet<string> userIds, HashSet<string> forumIds, List<string> texts,
            int limit = 100, int offset = 0)
        {
            // Kick off both cursor queries in parallel to hide PERMANENT round-trip latency
            var ttlCursorTask = _mongoDao.SearchCommentsCursored(cancellationToken, CommentsDataSource.TTL, contains,
                userIds, forumIds, texts, limit, offset);
            var permanentCursorTask = _mongoDao.SearchCommentsCursored(cancellationToken, CommentsDataSource.PERMANENT, contains,
                userIds, forumIds, texts, limit, offset);

            var ttlCursor = await ttlCursorTask;
            var results = await response.EventStream(cancellationToken, ttlCursor, comment => comment);

            if (results < limit)
            {
                var permanentCursor = await permanentCursorTask;
                await response.EventStream(cancellationToken, permanentCursor, comment => comment);
            }
        }
    }
}