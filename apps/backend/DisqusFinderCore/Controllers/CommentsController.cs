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
        public async Task<ActionResult<IEnumerable<Comment>>> getCommentById([FromRoute] string commentId)
        {
            var result = await _mongoDao.GetCommentAsync(commentId);
            return new OkObjectResult(result);
        }


        [HttpGet("search/{where}")]
        public async Task<ActionResult<IEnumerable<Comment>>> SearchComments([FromRoute] CommentsDataSource where,
            [FromQuery] string searchString, [FromQuery] DateTime? from = null, [FromQuery] DateTime? to = null,
            int limit = 100)
        {
            var result = await _mongoDao.SearchCommentsIn(where,
                searchString.ToSearchCriteria(), from, to, limit);
            return new OkObjectResult(result);
        }

        [HttpGet("last-by-user/{userId}")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetLastCommentsForUser([FromRoute] string userId)
        {
            var result = await _mongoDao.GetLastCommentsForUserAsync(userId);
            return new OkObjectResult(result);
        }

        [HttpGet("last-by-user-sse/{userId}")]
        public async Task GetLastCommentsForUserSse([FromRoute] string userId)
        {
            var cursor = await _mongoDao.GetLastCommentsForUserCursoredAsync(userId);
            var response = _httpContextAccessor.HttpContext.Response;
            await response.EventStream(cursor, comment => comment);
        }

        [HttpGet("recent")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetRecentComments([FromQuery] int lastSec = 60)
        {
            lastSec = lastSec > 60 ? 60 : lastSec < 0 ? 60 : lastSec;
            var result = await _mongoDao.QueryAllCommentsAsync(TimeSpan.FromSeconds(lastSec));
            return new OkObjectResult(result);
        }

        [HttpGet("search-sse/{where}")]
        public async Task SearchCommentsSse([FromRoute] CommentsDataSource where,
            [FromQuery] string searchString, [FromQuery] List<string> userIds,
            int limit = 100)
        {
            var response = _httpContextAccessor.HttpContext.Response;
            response.Headers.Add("Content-Type", "text/event-stream");
            response.Headers.Add("Connection", "keep-alive");
            var cursor = await _mongoDao.SearchCommentsInCursored(where,
                searchString.ToSearchCriteria(), userIds, null, null, limit, batchSize: 1);
            var alreadySent = new HashSet<string>();
            int id = 0;
            while (await cursor.MoveNextAsync())
            {
                var cursorBatch = cursor.Current;
                foreach (var comment in cursorBatch)
                {
                    await response.WriteAsync("data: " + JsonConvert.SerializeObject(comment,
                        new JsonSerializerSettings
                        {
                            ContractResolver =
                                new CamelCasePropertyNamesContractResolver()
                        }) + "\n\n");
                    alreadySent.Add(comment.CommentBody.DisqusId);
                    await response.Body.FlushAsync();
                }
            }

            await response.Body.FlushAsync();
        }

        [HttpGet("search-v2-sse/{contains}")]
        public async Task SearchCommentsV2Sse(CancellationToken cancellationToken, [FromQuery] List<string> userIds,
            [FromQuery] List<string> texts,
            [FromQuery] int limit = 100, [FromQuery] int offset = 100,
            [FromRoute] CommentSearchTextContains contains = CommentSearchTextContains.AND)
        {
            var response = _httpContextAccessor.HttpContext.Response;
            response.Headers.Add("Content-Type", "text/event-stream");
            response.Headers.Add("Connection", "keep-alive");
            var cursor = await _mongoDao.SearchCommentsCursored(cancellationToken, CommentsDataSource.TTL, contains,
                userIds,
                texts, limit, offset);
            var alreadySent = new HashSet<string>();
            var results = await FlushSearchResults(cancellationToken, response, CommentsDataSource.TTL, contains,
                userIds, texts, limit,
                offset);
            if (results < limit)
            {
                results += await FlushSearchResults(cancellationToken, response, CommentsDataSource.PERMANENT, contains,
                    userIds, texts,
                    limit - results, offset + results);
            }

            await response.Body.FlushAsync(cancellationToken);
        }

        private async Task<int> FlushSearchResults(CancellationToken cancellationToken, HttpResponse response,
            CommentsDataSource dataSource,
            CommentSearchTextContains contains,
            List<string> userIds, List<string> texts,
            int limit = 100, int offset = 100)
        {
            var cursor = await _mongoDao.SearchCommentsCursored(cancellationToken, dataSource, contains, userIds,
                texts, limit, offset);
            var alreadySent = new HashSet<string>();
            var results = 0;
            while (await cursor.MoveNextAsync(cancellationToken))
            {
                var cursorBatch = cursor.Current;
                foreach (var comment in cursorBatch)
                {
                    ++results;
                    await response.WriteAsync("data: " + JsonConvert.SerializeObject(comment,
                        new JsonSerializerSettings
                        {
                            ContractResolver =
                                new CamelCasePropertyNamesContractResolver()
                        }) + "\n\n", cancellationToken);
                    alreadySent.Add(comment.CommentBody.DisqusId);
                    await response.Body.FlushAsync(cancellationToken);
                }
            }

            return results;
        }
    }
}