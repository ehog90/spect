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

        /// <summary>Returns time-series comment counts for a thread, suitable for charting activity over time.</summary>
        /// <param name="threadId">Disqus thread ID.</param>
        /// <param name="hours">When positive, restricts the series to the last N hours; 0 returns all data (default 0).</param>
        /// <returns>200 with stat points; 404 if the thread is not found.</returns>
        [HttpGet("{threadId}/stats")]
        public async Task<ActionResult<IEnumerable<ThreadStatPoint>>> GetThreadStats([FromRoute] string threadId,
            CancellationToken cancellationToken, [FromQuery] int hours = 0)
        {
            var thread = await _mongoDao.GetThreadAsync(threadId, cancellationToken);
            if (thread == null)
            {
                return new NotFoundResult();
            }

            DateTime? from = hours > 0 ? DateTime.UtcNow.AddHours(-hours) : null;
            return new OkObjectResult(thread.GetStatPoints(from));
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

            var result = await _mongoDao.GetThreadAsync(threadId, cancellationToken);
            if (result == null)
            {
                return new NotFoundResult();
            }

            // Fetch one extra root to learn whether another page exists without a separate count query.
            var rows = await _mongoDao.GetChronologyRootsAsync(threadId, result.Created, after, limit + 1,
                cancellationToken);
            var hasMore = rows.Count > limit;
            var page = rows.Take(limit).ToList();

            var participatedUsers = after == null
                ? await _mongoDao.GetParticipatedUsersAsync(threadId, result.Created, cancellationToken)
                : null;

            return new CommentChronologyView
            {
                Chronology = CommentChronology.BuildPage(page),
                Thread = result,
                ParticipatedUsers = participatedUsers,
                NextCursor = hasMore ? ChronologyCursor.From(page[^1].CommentBody).Encode() : null
            };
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
            var chronology = CommentChronology.InitTree(comments);

            var now = DateTime.UtcNow;
            var title = result.CleanTitle ?? result.Title ?? threadId;
            var forum = result.ForumId ?? "unknown";

            var sb = new StringBuilder();
            sb.AppendLine($"# AI CONTEXT: Threaded comment discussion export. Thread: \"{title}\" | Forum: {forum} | Exported: {now:yyyy-MM-dd HH:mm:ss} UTC. Each line starts with [timestamp] author: message. Two spaces of indentation per reply level; indented comments are replies to the nearest less-indented comment above them.");
            sb.AppendLine($"Thread: {title}");
            sb.AppendLine($"Forum: {forum}");
            sb.AppendLine($"URL: {result.Link}");
            sb.AppendLine($"Exported: {now:yyyy-MM-dd HH:mm:ss} UTC");
            sb.AppendLine(new string('-', 80));

            foreach (var node in chronology)
                AppendChronologyNode(sb, node, 0);

            var bytes = Encoding.UTF8.GetBytes(sb.ToString());
            var slugPart = result.Slug ?? threadId;
            var timestamp = now.ToString("yyyy-MM-dd_HH-mm-ss");
            var fileName = $"{timestamp}_{forum}_{slugPart}.txt";

            return new FileContentResult(bytes, "text/plain; charset=utf-8")
            {
                FileDownloadName = fileName
            };
        }

        private static void AppendChronologyNode(StringBuilder sb, CommentChronology node, int depth)
        {
            var indent = new string(' ', depth * 2);
            var author = node.Comment.CommentBody?.Author?.DisplayName
                         ?? node.Comment.CommentBody?.Author?.UserName
                         ?? "Unknown";
            var time = node.Comment.CommentBody?.Time.ToString("yyyy-MM-dd HH:mm") ?? "?";
            var message = node.Comment.CommentBody?.Message?.Raw
                ?.Replace("\r", "").Replace("\n", " ") ?? "";
            sb.AppendLine($"{indent}[{time}] {author}: {message}");

            foreach (var child in node.Children)
                AppendChronologyNode(sb, child, depth + 1);
        }
    }
}