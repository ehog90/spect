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
        public async Task GetLastCommentsForUserSse(CancellationToken cancellationToken, [FromRoute] string userId)
        {
            var cursor = await _mongoDao.GetLastCommentsForUserCursoredAsync(userId);
            var response = _httpContextAccessor.HttpContext.Response;
            response.Headers.Add("Content-Type", "text/event-stream");
            response.Headers.Add("Connection", "keep-alive");
            await response.EventStream(cancellationToken, cursor, comment => comment);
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
            response.Headers.Add("Content-Type", "text/event-stream");
            response.Headers.Add("Connection", "keep-alive");
            var results = await FlushSearchResults(cancellationToken, response, CommentsDataSource.TTL, contains,
                userIds, forumIds, texts, limit,
                offset);
            if (results < limit)
            {
                await FlushSearchResults(cancellationToken, response, CommentsDataSource.PERMANENT, contains,
                    userIds, forumIds, texts,
                    limit - results, offset + results);
            }

            await response.Body.FlushAsync(cancellationToken);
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
    }
}