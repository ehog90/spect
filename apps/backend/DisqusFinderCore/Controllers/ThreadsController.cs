using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/threads")]
    public class ThreadsController
    {
        private readonly IMongoDao _mongoDao;

        public ThreadsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("search")]
        public async Task<ActionResult<IEnumerable<SavedThread>>> SearchThreads([FromQuery] string searchString,
            [FromQuery] int limit = 100)
        {
            if (string.IsNullOrEmpty(searchString))
            {
                return new List<SavedThread>();
            }

            var result = await _mongoDao.SearchThreadAsync(searchString, limit);
            return new OkObjectResult(result);
        }

        [HttpGet("")]
        public async Task<ActionResult<IEnumerable<SavedThread>>> GetThreads(CancellationToken cancellationToken,
            [FromQuery] int hours,
            [FromQuery] int limit = 100)
        {
            if (hours > 168 || hours < 1)
            {
                return new BadRequestResult();
            }

            var result = await _mongoDao.GetLastThreadsAsync(cancellationToken, TimeSpan.FromHours(hours), limit);
            return new OkObjectResult(result);
        }

        [HttpGet("today")]
        public async Task<ActionResult<IEnumerable<SavedThread>>> GetThreadsToday(CancellationToken cancellationToken,
            [FromQuery] int limit = 100)
        {
            var result = await _mongoDao.GetLastThreadsTodayAsync(cancellationToken, limit);
            return new OkObjectResult(result);
        }

        [HttpGet("chronology/{threadId}")]
        public async Task<ActionResult<CommentChronologyView>> GetChronology([FromRoute] string threadId)
        {
            var result = await _mongoDao.GetThreadAsync(threadId);
            if (result == null)
            {
                return new NotFoundResult();
            }

            var comments = await _mongoDao.GetCommentsForThreadAsync(threadId, result.Created);
            var chronology = CommentChronology.InitTree(comments);
            return new CommentChronologyView
                {Chronology = chronology, Thread = result, ParticipatedUsers = chronology.GetParticipatedUsers()};
        }
    }
}