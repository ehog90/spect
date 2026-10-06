using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Enums;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Controllers
{
    [Route("/api/media")]
    public class MediaController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IMediaHandlerService _mediaHandlerService;

        public MediaController(IMongoDao mongoDao, IMediaHandlerService mediaHandlerService)
        {
            _mongoDao = mongoDao;
            _mediaHandlerService = mediaHandlerService;
        }

        [HttpGet("all/last-day")]
        public async Task<IEnumerable<BasicMediaInfo>> GetSavedMediaLastDay(CancellationToken cancellationToken,
            [FromQuery] int limit = 200,
            [FromQuery] int offset = 0,
            [FromQuery] string forumId = "ALL",
            [FromQuery] ImageKind imageKind = ImageKind.ALL)
        {
            var results = (await _mongoDao.GetSavedMediaAsync(cancellationToken, TimeSpan.FromDays(1), imageKind,
                    forumId,
                    limit,
                    offset))
                .Select(BasicMediaInfo.FromMediaObject);

            //Temporary solution
            return forumId switch
            {
                "ALL" => results,
                _ => results.Where(r => r.LastForum == forumId)
            };
        }

        [HttpGet("all/last-day/stream")]
        public async Task GetSavedMediaLastDayStream(CancellationToken cancellationToken,
            [FromQuery] int limit = 200,
            [FromQuery] int offset = 0,
            [FromQuery] string forumId = "ALL",
            [FromQuery] ImageKind imageKind = ImageKind.ALL)
        {
            await SseHelper.InitAsync(Response, cancellationToken);

            var stream = _mongoDao.GetSavedMediaStreamAsync(cancellationToken, TimeSpan.FromDays(1), imageKind,
                forumId, limit, offset);

            await SseHelper.WriteItemsAsync(Response, ProjectAndFilter(stream, forumId), cancellationToken);
        }

        private static async IAsyncEnumerable<BasicMediaInfo> ProjectAndFilter(
            IAsyncEnumerable<MediaWithComments> source,
            string forumId,
            [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await foreach (var item in source.WithCancellation(cancellationToken))
            {
                var info = BasicMediaInfo.FromMediaObject(item);
                if (forumId == "ALL" || info.LastForum == forumId)
                    yield return info;
            }
        }

        [HttpGet("by-user/{userId}")]
        public async Task<IEnumerable<BasicMediaInfo>> GetSavedMediaByUserIdV2(CancellationToken cancellationToken,
            [FromRoute] string userId,
            [FromQuery] string forumId = "ALL",
            [FromQuery] ImageKind imageKind = ImageKind.ALL,
            [FromQuery] int limit = 200, [FromQuery] int offset = 0)
        {
            return (await _mongoDao.GetSavedMediaByUserIdAsync(cancellationToken, userId, imageKind, forumId, limit,
                    offset))
                .Select(BasicMediaInfo.FromMediaObject);
        }

        [HttpGet("by-user/{userId}/stream")]
        public async Task GetSavedMediaByUserIdStream(CancellationToken cancellationToken,
            [FromRoute] string userId,
            [FromQuery] string forumId = "ALL",
            [FromQuery] ImageKind imageKind = ImageKind.ALL,
            [FromQuery] int limit = 200, [FromQuery] int offset = 0)
        {
            await SseHelper.InitAsync(Response, cancellationToken);

            var stream = _mongoDao.GetSavedMediaByUserIdStreamAsync(cancellationToken, userId, imageKind, forumId,
                limit, offset);

            await SseHelper.WriteItemsAsync(Response, Project(stream), cancellationToken);
        }

        private static async IAsyncEnumerable<BasicMediaInfo> Project(
            IAsyncEnumerable<MediaWithComments> source,
            [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await foreach (var item in source.WithCancellation(cancellationToken))
                yield return BasicMediaInfo.FromMediaObject(item);
        }

        [HttpGet("{mediaName}/comments")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentsForSavedMedia([FromRoute]         string mediaName,
                    CancellationToken cancellationToken)
                {
                    var media = await _mongoDao.GetSavedMediaByIdAsync(mediaName, cancellationToken);
            if (media == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(media.Comments.OrderByDescending(x => x.CommentBody.Time));
        }

        [HttpPost("bulk-delete")]
        public async Task BulkDeleteMedia([FromBody] BulkDeleteMediaRequest bulkDeleteMediaRequest,
            CancellationToken cancellationToken)
        {
            foreach (var mediaName in bulkDeleteMediaRequest.MediaNames)
            {
                _mediaHandlerService.UnlinkMedia(mediaName);
                await _mongoDao.RemoveSavedMediaAsync(mediaName, cancellationToken);
            }
        }
    }
}