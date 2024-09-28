using System;
using System.Collections.Generic;
using System.Text;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/comment-dump")]
    public class CommentDumpController : Controller
    {
        public readonly IMongoDao _mongoDao;
        
        public CommentDumpController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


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