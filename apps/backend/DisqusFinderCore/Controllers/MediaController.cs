using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Enums;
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
        public async Task<IEnumerable<BasicMediaInfo>> GetSavedMediaLastDay(CancellationToken cancellationToken,
            [FromQuery] int limit = 200,
            [FromQuery] int offset = 0,
            [FromQuery] string forumId = "ALL",
            [FromQuery] ImageKind imageKind = ImageKind.ALL)
        {
            var results =  (await _mongoDao.GetSavedMediaAsync(cancellationToken, TimeSpan.FromDays(1), imageKind, forumId,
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