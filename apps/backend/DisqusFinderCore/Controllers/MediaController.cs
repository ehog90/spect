using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/media")]
    public class MediaController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IHttpContextAccessor _httpContextAccessor;

        public MediaController(IMongoDao mongoDao, IHttpContextAccessor httpContextAccessor)
        {
            _mongoDao = mongoDao;
            _httpContextAccessor = httpContextAccessor;
        }


        [HttpGet("all/last-day")]
        public async Task<List<BasicMediaInfoByForum>> GetSavedMediaLastDay(CancellationToken cancellationToken)
        {
            return (await _mongoDao.GetSavedMediaAsync(cancellationToken, TimeSpan.FromDays(1))).ByForum();
        }

        [HttpGet("v2/all/last-day")]
        public async Task<IEnumerable<BasicMediaInfo>> GetSavedMediaLastDayV2(CancellationToken cancellationToken,
            [FromQuery] int limit = 200,
            [FromQuery] int offset = 0)
        {
            return (await _mongoDao.GetSavedMediaAsync(cancellationToken, TimeSpan.FromDays(1), limit, offset))
                .Select(BasicMediaInfo.FromMediaObject);
        }

        [HttpGet("v2/all/last-day-sse")]
        public async Task GetSavedMediaLastDayV2Sse(CancellationToken cancellationToken, [FromQuery] int limit = 200,
            [FromQuery] int offset = 0)
        {
            var cursor =
                await _mongoDao.GetSavedMediaCursoredAsync(cancellationToken, TimeSpan.FromDays(1), limit, offset);
            var response = _httpContextAccessor.HttpContext.Response;
            response.Headers.Add("Content-Type", "text/event-stream");
            response.Headers.Add("Connection", "keep-alive");
            await response.EventStream(cancellationToken, cursor, BasicMediaInfo.FromMediaObject);
        }


        [HttpGet("by-user/{userId}")]
        public async Task<List<BasicMediaInfoByForum>> GetSavedMediaByUserId(CancellationToken cancellationToken,
            [FromRoute] string userId)
        {
            return (await _mongoDao.GetSavedMediaByUserIdAsync(cancellationToken, userId)).ByForum();
        }

        [HttpGet("v2/by-user/{userId}")]
        public async Task<IEnumerable<BasicMediaInfo>> GetSavedMediaByUserIdV2(CancellationToken cancellationToken,
            [FromRoute] string userId,
            [FromQuery] int limit = 200, [FromQuery] int offset = 0)
        {
            return (await _mongoDao.GetSavedMediaByUserIdAsync(cancellationToken, userId, limit, offset))
                .Select(BasicMediaInfo.FromMediaObject);
        }

        [HttpGet("v2/by-user-sse/{userId}")]
        public async Task GetSavedMediaByUserIdV2Sse(CancellationToken cancellationToken, [FromRoute] string userId,
            [FromQuery] int limit = 200, [FromQuery] int offset = 0)
        {
            var cursor = await _mongoDao.GetSavedMediaByUserIdCursoredAsync(cancellationToken, userId, limit, offset);
            var response = _httpContextAccessor.HttpContext.Response;
            response.Headers.Add("Content-Type", "text/event-stream");
            response.Headers.Add("Connection", "keep-alive");
            await response.EventStream(cancellationToken, cursor, BasicMediaInfo.FromMediaObject);
        }

        [HttpGet("{mediaName}/comments")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentsForSavedMedia([FromRoute] string mediaName)
        {
            var media = await _mongoDao.GetSavedMediaByIdAsync(mediaName);
            if (media == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(media.Comments.OrderByDescending(x => x.CommentBody.Time));
        }
    }
}