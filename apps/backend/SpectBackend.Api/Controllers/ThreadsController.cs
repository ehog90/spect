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
    [Route("/api/threads")]
    public class ThreadsController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public ThreadsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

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