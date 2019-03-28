using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/media")]
    public class MediaController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public MediaController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("all/last-day")]
        public async Task<List<BasicMediaInfoByForum>> GetSavedMediaLastDay()
        {
            return (await _mongoDao.GetSavedMediaByForums(TimeSpan.FromDays(1))).ByForum();
        }

        [HttpGet("v2/all/last-day")]
        public async Task<IEnumerable<BasicMediaInfo>> GetSavedMediaLastDayV2([FromQuery] int limit = 200, [FromQuery] int offset = 0)
        {
            return (await _mongoDao.GetSavedMediaByForums(TimeSpan.FromDays(1), limit, offset))
                .Select(BasicMediaInfo.FromMediaObject);
        }


        [HttpGet("by-user/{userId}")]
        public async Task<List<BasicMediaInfoByForum>> GetSavedMediaByUserId([FromRoute] string userId)
        {
            return (await _mongoDao.GetSavedMediaByUserId(userId)).ByForum();
        }

        [HttpGet("v2/by-user/{userId}")]
        public async Task<IEnumerable<BasicMediaInfo>> GetSavedMediaByUserIdV2([FromRoute] string userId,
            [FromQuery] int limit = 200, [FromQuery] int offset = 0)
        {
            return (await _mongoDao.GetSavedMediaByUserId(userId, limit, offset))
                .Select(BasicMediaInfo.FromMediaObject);
        }

        [HttpGet("{mediaName}/comments")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentsForSavedMedia([FromRoute] string mediaName)
        {
            var media = await _mongoDao.GetSavedMediaById(mediaName);
            if (media == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(media.Comments.OrderByDescending(x => x.CommentBody.Time));
        }
    }
}