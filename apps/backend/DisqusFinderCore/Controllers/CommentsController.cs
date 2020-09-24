using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Enums;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json;
using Newtonsoft.Json.Serialization;

namespace DisqusFinderCore.Controllers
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
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentById([FromRoute] string commentId)
        {
            var result = await _mongoDao.GetCommentAsync(commentId);
            return new OkObjectResult(result);
        }


        [HttpGet("last-by-user/{userId}")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetLastCommentsForUser([FromRoute] string userId)
        {
            var result = await _mongoDao.GetLastCommentsForUserAsync(userId);
            return new OkObjectResult(result);
        }

        [HttpGet("last-by-user-sse/{userId}")]
        public async Task GetLastCommentsForUserSse(CancellationToken cancellationToken, [FromRoute] string userId,
            [FromQuery] int limit = 100)
        {
            var response = _httpContextAccessor.HttpContext.Response;
            var userIds = new HashSet<string> {userId};
            var texts = new List<string> {null};
            response.AddSseHeaders();
            await SearchComments(cancellationToken, response, CommentSearchTextContains.AND, userIds,
                new HashSet<string>(), texts, limit);
            await response.Body.FlushAsync(cancellationToken);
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
            [FromQuery] int limit = 100, [FromQuery] int offset = 100,
            [FromRoute] CommentSearchTextContains contains = CommentSearchTextContains.AND)
        {
            var response = _httpContextAccessor.HttpContext.Response;
            response.AddSseHeaders();
            await SearchComments(cancellationToken, response, contains,
                userIds, forumIds, texts, limit,
                offset);
            await response.Body.FlushAsync(cancellationToken);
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

        [HttpGet("by-watch-rule/{slug}")]
        public async Task<List<CommentWithMatch>> GetSavedCommentsForWatchRule(CancellationToken cancellationToken,
            [FromRoute] string slug,
            [FromQuery] int days = 14, [FromQuery] int limit = 200)
        {
            var timeSpan = TimeSpan.FromDays(days);
            return await _mongoDao.GetCommentsForWatchRuleAsync(cancellationToken, slug, timeSpan, limit);
        }

        [HttpGet("pastes")]
        public async Task<IEnumerable<CommentWithPastes>> GetPastes(CancellationToken cancellationToken,
            [FromQuery] int limit = 100)
        {
            return await _mongoDao.GetPastesAsync(cancellationToken, limit);
        }

        private async Task<int> FlushSearchResults(CancellationToken cancellationToken, HttpResponse response,
            CommentsDataSource dataSource,
            CommentSearchTextContains contains,
            HashSet<string> userIds, HashSet<string> forumIds, List<string> texts,
            int limit = 100, int offset = 100)
        {
            var cursor = await _mongoDao.SearchCommentsCursored(cancellationToken, dataSource, contains, userIds,
                forumIds,
                texts, limit, offset);
            var count = await response.EventStream(cancellationToken, cursor, comment => comment);
            return count;
        }

        private async Task SearchComments(CancellationToken cancellationToken, HttpResponse response,
            CommentSearchTextContains contains,
            HashSet<string> userIds, HashSet<string> forumIds, List<string> texts,
            int limit = 100, int offset = 100)
        {
            var results = await FlushSearchResults(cancellationToken, response, CommentsDataSource.TTL, contains,
                userIds, forumIds, texts, limit,
                offset);
            if (results < limit)
            {
                await FlushSearchResults(cancellationToken, response, CommentsDataSource.PERMANENT, contains,
                    userIds, forumIds, texts,
                    limit - results, offset + results);
            }
        }
    }
}