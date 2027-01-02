using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Controllers
{
    /// <summary>Retrieves saved Disqus threads and their paginated chronological comment views.</summary>
    [Route("/api/threads")]
    public class ThreadsController : Controller
    {
        private const string BucketWidthError = "bucketMinutes must be 1, 2, 5 or 10.";

        private static bool IsBucketWidth(int minutes) => minutes is 1 or 2 or 5 or ThreadStatBucket.BucketMinutes;

        private readonly IMongoDao _mongoDao;

        public ThreadsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        /// <summary>Returns threads whose title or slug matches the search string.</summary>
        /// <param name="searchString">Full-text search string.</param>
        /// <param name="limit">Maximum number of results (default 100).</param>
        [HttpGet("search")]
        public async Task<ActionResult<IEnumerable<SavedThread>>> SearchThreads([FromQuery] string searchString,
            [FromQuery] int limit = 100, CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrEmpty(searchString))
            {
                return new List<SavedThread>();
            }

            var result = await _mongoDao.SearchThreadAsync(searchString, limit, cancellationToken);
            return new OkObjectResult(result);
        }

        /// <summary>Streams thread search results as server-sent events (SSE).</summary>
        /// <param name="searchString">Full-text search string.</param>
        /// <param name="limit">Maximum number of results (default 100).</param>
        [HttpGet("search/stream")]
        public async Task SearchThreadsStream(CancellationToken cancellationToken, [FromQuery] string searchString,
            [FromQuery] int limit = 100)
        {
            await SseHelper.InitAsync(Response, cancellationToken);
            if (string.IsNullOrEmpty(searchString))
            {
                await SseHelper.WriteItemsAsync(Response, Array.Empty<SavedThread>(), cancellationToken);
                return;
            }

            using var cursor = await _mongoDao.SearchThreadCursorAsync(searchString, limit, cancellationToken);
            await SseHelper.WriteItemsAsync(Response, cursor, cancellationToken);
        }

        /// <summary>Returns threads active within the given trailing window, optionally filtered by title/slug.</summary>
        /// <param name="hours">Trailing window in hours (1–168).</param>
        /// <param name="search">Optional title/slug filter.</param>
        /// <param name="limit">Maximum number of results (default 100).</param>
        [HttpGet("")]
        public async Task<ActionResult<IEnumerable<SavedThread>>> GetThreads(CancellationToken cancellationToken,
            [FromQuery] int hours,
            [FromQuery] string search = "",
            [FromQuery] int limit = 100)
        {
            if (hours > 168 || hours < 1)
            {
                return new BadRequestResult();
            }
            if (string.IsNullOrEmpty(search))
            {
                var result = await _mongoDao.GetLastThreadsAsync(cancellationToken, TimeSpan.FromHours(hours), limit);
                return new OkObjectResult(result);
            }
            else
            {
                var result = await _mongoDao.GetLastThreadsFilteredAsync(cancellationToken, TimeSpan.FromHours(hours), search, limit);  
                return new OkObjectResult(result);
            }
        }

        /// <summary>Returns the newest threads of one forum, by creation time descending.</summary>
        /// <param name="forumId">Disqus forum ID (short name).</param>
        /// <param name="limit">Maximum number of results (1–200, default 20).</param>
        /// <param name="before">Only threads created before this time; pass the <c>created</c> of the last thread of the previous page.</param>
        /// <returns>200 with the threads (empty when the forum has none); 400 when <paramref name="limit"/> is out of range.</returns>
        [HttpGet("by-forum/{forumId}")]
        public async Task<ActionResult<IEnumerable<SavedThread>>> GetLastThreadsOfForum([FromRoute] string forumId,
            CancellationToken cancellationToken, [FromQuery] int limit = 20, [FromQuery] DateTime? before = null)
        {
            if (limit is < 1 or > 200)
            {
                return new BadRequestResult();
            }

            var result = await _mongoDao.GetLastThreadsOfForumAsync(forumId, limit,
                before?.ToUniversalTime(), cancellationToken);
            return new OkObjectResult(result);
        }

        /// <summary>Returns threads that received comments today (UTC), optionally filtered by title/slug.</summary>
        /// <param name="search">Optional title/slug filter.</param>
        /// <param name="limit">Maximum number of results (default 100).</param>
        [HttpGet("today")]
        public async Task<ActionResult<IEnumerable<SavedThread>>> GetThreadsToday(CancellationToken cancellationToken,
            [FromQuery] string search = "",
            [FromQuery] int limit = 100)
        {
            if (string.IsNullOrEmpty(search))
            {
                var result = await _mongoDao.GetLastThreadsTodayAsync(cancellationToken, limit);
                return new OkObjectResult(result);
            }
            else
            {
                var result = await _mongoDao.GetLastThreadsTodayFilteredAsync(cancellationToken, search, limit);
                return new OkObjectResult(result);
            }
        }

        /// <summary>Returns one thread.</summary>
        /// <param name="threadId">Disqus thread ID.</param>
        /// <returns>200 with the thread; 404 if it is not found.</returns>
        [HttpGet("{threadId}")]
        public async Task<ActionResult<SavedThread>> GetThread([FromRoute] string threadId,
            CancellationToken cancellationToken)
        {
            var thread = await _mongoDao.GetThreadAsync(threadId, cancellationToken);
            return thread == null ? new NotFoundResult() : thread;
        }

        /// <summary>
        /// Returns what each user did in a thread: comments and votes cast per time bucket, reactions received and
        /// whom they reacted to.
        /// </summary>
        /// <param name="threadId">Disqus thread ID.</param>
        /// <param name="bucketMinutes">Width of a bucket: 1, 2, 5 or 10 (default).</param>
        /// <returns>200 with the users, most active first; 400 for another width; 404 if the thread is not found.</returns>
        [HttpGet("{threadId}/user-activity")]
        public async Task<ActionResult<ThreadUserActivity>> GetThreadUserActivity([FromRoute] string threadId,
            CancellationToken cancellationToken, [FromQuery] int bucketMinutes = ThreadStatBucket.BucketMinutes)
        {
            if (!IsBucketWidth(bucketMinutes))
            {
                return new BadRequestObjectResult(BucketWidthError);
            }

            if (await _mongoDao.GetThreadAsync(threadId, cancellationToken) == null)
            {
                return new NotFoundResult();
            }

            var comments = _mongoDao.GetThreadCommentActivityAsync(threadId, cancellationToken);
            var votes = _mongoDao.GetThreadVotesAsync(threadId, cancellationToken);
            return ThreadUserActivityBuilder.Build(await comments, await votes, bucketMinutes);
        }

        /// <summary>Returns the comments of a thread in which the geolocation step of spect-ai-pipeline found a place, newest first.</summary>
        /// <param name="threadId">Disqus thread ID.</param>
        /// <param name="minZoom">Only places at least this precise, 0 to 18 (see <see cref="CommentsController.MinZoomError"/>).</param>
        /// <returns>200 with the comments and their <c>geo</c>; empty when none has a place; 400 for a minZoom out of range.</returns>
        [HttpGet("{threadId}/places")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetThreadPlaces([FromRoute] string threadId,
            CancellationToken cancellationToken, [FromQuery] int minZoom = 0)
        {
            if (CommentsController.MinZoomError(minZoom) is { } minZoomError)
            {
                return minZoomError;
            }

            return await _mongoDao.GetThreadLocatedCommentsAsync(threadId, minZoom, cancellationToken);
        }

        /// <summary>Returns time-series comment counts for a thread, suitable for charting activity over time.</summary>
        /// <param name="threadId">Disqus thread ID.</param>
        /// <param name="hours">When positive, restricts the series to the last N hours; 0 returns all data (default 0).</param>
        /// <param name="bucketMinutes">Width of a point: 10 (default, the stored counters), or 1, 2 or 5 counted
        /// from the comments and votes.</param>
        /// <returns>200 with stat points; 400 for another width; 404 if the thread is not found.</returns>
        [HttpGet("{threadId}/stats")]
        public async Task<ActionResult<IEnumerable<ThreadStatPoint>>> GetThreadStats([FromRoute] string threadId,
            CancellationToken cancellationToken, [FromQuery] int hours = 0,
            [FromQuery] int bucketMinutes = ThreadStatBucket.BucketMinutes)
        {
            if (!IsBucketWidth(bucketMinutes))
            {
                return new BadRequestObjectResult(BucketWidthError);
            }

            var thread = await _mongoDao.GetThreadAsync(threadId, cancellationToken);
            if (thread == null)
            {
                return new NotFoundResult();
            }

            DateTime? from = hours > 0 ? DateTime.UtcNow.AddHours(-hours) : null;
            if (bucketMinutes == ThreadStatBucket.BucketMinutes)
            {
                return new OkObjectResult(thread.GetStatPoints(from));
            }

            var comments = _mongoDao.GetThreadCommentActivityAsync(threadId, cancellationToken);
            var votes = _mongoDao.GetThreadVotesAsync(threadId, cancellationToken);
            return new OkObjectResult(ThreadStatPoint.From(await comments, await votes, bucketMinutes, from));
        }

        /// <summary>
        /// Returns a paginated chronological view of a thread's comments, ordered oldest-first with nested reply trees.
        /// On the first page, also returns the full list of participating user IDs.
        /// </summary>
        /// <param name="threadId">Disqus thread ID.</param>
        /// <param name="limit">Page size (1–200, default 50).</param>
        /// <param name="cursor">Opaque pagination cursor returned by the previous page; omit for the first page.</param>
        /// <returns>200 with the page; 404 if the thread is not found.</returns>
        [HttpGet("chronology/{threadId}")]
        public async Task<ActionResult<CommentChronologyView>> GetChronology([FromRoute] string threadId,
            CancellationToken cancellationToken, [FromQuery] int limit = 50, [FromQuery] string cursor = null)
        {
            if (limit < 1 || limit > 200)
            {
                return new BadRequestObjectResult("limit must be between 1 and 200.");
            }

            ChronologyCursor after = null;
            if (!string.IsNullOrEmpty(cursor) && !ChronologyCursor.TryParse(cursor, out after))
            {
                return new BadRequestObjectResult("cursor is invalid.");
            }

            var view = await _mongoDao.GetChronologyPageAsync(threadId, limit, after, cancellationToken);
            return view == null ? new NotFoundResult() : view;
        }

        /// <summary>Downloads the full thread as a plain-text file with indented reply trees, intended for use as AI context.</summary>
        /// <param name="threadId">Disqus thread ID.</param>
        /// <returns>A UTF-8 <c>.txt</c> file; 404 if the thread is not found.</returns>
        [HttpGet("chronology/{threadId}/txt")]
        public async Task<IActionResult> GetChronologyTxt([FromRoute] string threadId,
            CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetThreadAsync(threadId, cancellationToken);
            if (result == null)
                return new NotFoundResult();

            var comments = await _mongoDao.GetCommentsForThreadAsync(threadId, result.Created, cancellationToken);
            var export = ThreadChronologyText.Build(result, threadId, comments, DateTime.UtcNow);
            var bytes = Encoding.UTF8.GetBytes(export.Text);
            var fileName = export.FileName;

            return new FileContentResult(bytes, "text/plain; charset=utf-8")
            {
                FileDownloadName = fileName
            };
        }
    }
}