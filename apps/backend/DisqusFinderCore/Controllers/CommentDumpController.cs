using System;
using System.Collections.Generic;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/comment-dump")]
    public class CommentDumpController : Controller
    {
        private IMongoDao _mongoDao;


        public CommentDumpController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("user/{userId}")]
        public async Task<FileContentResult> DownloadUserComments(CancellationToken cancellationToken,
            [FromRoute] string userId)
        {
            var cursor = await _mongoDao.GetAllCommentsFromWatchedUserAsync(cancellationToken, userId);
            var content = cursor.FormatForFile(false);
            return File(Encoding.UTF8.GetBytes(content.Item1), "application/text",
                $"regospect-user-results_{content.Item2?.UserName ?? userId}-{DateTime.Now}.txt");
        }

        [HttpGet("user/{userId}/all")]
        public async Task<FileContentResult> DownloadUserCommentsAll(CancellationToken cancellationToken,
            [FromRoute] string userId,
            [FromQuery] int daysBack = 7, [FromQuery] int limit = 1000)
        {
            var cursor = await _mongoDao.GetAllCommentsFromWatchedUserAllAsync(cancellationToken, userId,
                TimeSpan.FromDays(daysBack), limit);
            var content = cursor.FormatForFile(false);
            return File(Encoding.UTF8.GetBytes(content.Item1), "application/text",
                $"regospect-user-results_{content.Item2?.UserName ?? userId}-{DateTime.Now}.txt");
        }

        [HttpGet("keywords")]
        public FileContentResult DownloadContainsAllKeywords([FromQuery] IEnumerable<string> keywords,
            [FromQuery] bool containsAll = false)
        {
            var cursor = _mongoDao.GetAllCommentsMatchesAsync(keywords, containsAll);
            var content = cursor.FormatForFile(true, keywords);
            return File(Encoding.UTF8.GetBytes(content.Item1), "application/text",
                $"regospect-comment-results_kw-{DateTime.Now}.txt");
        }
    }
}