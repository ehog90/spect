using System;
using System.Collections.Generic;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Exports raw comment data as downloadable text files.</summary>
    [Route("/api/comment-dump")]
    public class CommentDumpController : Controller
    {
        public readonly IMongoDao _mongoDao;

        public CommentDumpController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        /// <summary>Downloads a text file containing comments that match the given keywords.</summary>
        /// <param name="keywords">Set of keywords to search for.</param>
        /// <param name="containsAll">When <c>true</c>, a comment must contain all keywords; when <c>false</c>, any keyword matches (default false).</param>
        [HttpGet("keywords")]
        public FileContentResult DownloadContainsAllKeywords([FromQuery] HashSet<string> keywords,
            [FromQuery] bool containsAll = false)
        {
            var cursor = _mongoDao.GetAllCommentsMatchesAsync(keywords, containsAll);
            var content = cursor.FormatForFile(true, keywords);
            return File(Encoding.UTF8.GetBytes(content.Item1), "application/text",
                $"spect-comment-results_kw-{DateTime.Now}.txt");
        }
    }
}