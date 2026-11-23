using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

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

        [HttpGet("by-user/{userId}/hour")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetUserCommentsInHour([FromRoute] string userId,
            [FromQuery] DateTime? date, [FromQuery] int? hour, CancellationToken cancellationToken)
        {
            if (date == null || hour is null or < 0 or > 23)
            {
                return BadRequest("date (yyyy-MM-dd) and hour (0-23) are required.");
            }

            var hourStart = DateTime.SpecifyKind(date.Value.Date.AddHours(hour.Value), DateTimeKind.Utc);
            var result = await _mongoDao.GetUserCommentsInHourAsync(cancellationToken, userId, hourStart);
            return new OkObjectResult(result);
        }

        [HttpGet("last-by-user-sse/{userId}")]
        public async Task GetLastCommentsForUserSse(CancellationToken cancellationToken, [FromRoute] string userId,
            [FromQuery] string before = null, [FromQuery] int days = 7)
        {
            var response = _httpContextAccessor?.HttpContext?.Response;
            ChronologyCursor beforeCursor = null;
            if (!string.IsNullOrEmpty(before) && !ChronologyCursor.TryParse(before, out beforeCursor))
            {
                response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }

            days = Math.Clamp(days, 1, 30);
            response.AddSseHeaders();
            var cursor = await _mongoDao.GetLastCommentsForUserCursorAsync(cancellationToken, userId,
                TimeSpan.FromDays(days), beforeCursor);
            await response.EventStream(cancellationToken, cursor, comment => comment);
            await response?.Body.FlushAsync(cancellationToken)!;
        }

        [HttpGet("by-user/{userId}/word-cloud")]
        public async Task<ActionResult<Dictionary<string, int>>> GetUserWordCloud([FromRoute] string userId,
            CancellationToken cancellationToken, [FromQuery] int days = 7, [FromQuery] bool hungarianStem = false)
        {
            days = Math.Clamp(days, 1, 365);
            using var cursor = await _mongoDao.GetLastCommentMessagesForUserCursorAsync(cancellationToken, userId,
                TimeSpan.FromDays(days));
            var counts = await WordCloudBuilder.CountAsync(cursor, hungarianStem, cancellationToken);
            return new OkObjectResult(counts);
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
            [FromQuery] int limit = 100, [FromQuery] string before = null,
            [FromRoute] CommentSearchTextContains contains = CommentSearchTextContains.AND)
        {
            var response = _httpContextAccessor.HttpContext?.Response;
            ChronologyCursor beforeCursor = null;
            if (!string.IsNullOrEmpty(before) && !ChronologyCursor.TryParse(before, out beforeCursor))
            {
                response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }

            response.AddSseHeaders();
            await SearchComments(cancellationToken, response, contains,
                userIds, forumIds, texts, limit, beforeCursor);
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
            int limit = 100, ChronologyCursor before = null)
        {
            var cursor = await _mongoDao.SearchCommentsCursored(cancellationToken, contains,
                userIds, forumIds, texts, limit, before);
            await response.EventStream(cancellationToken, cursor, comment => comment);
        }
    }
}