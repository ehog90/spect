using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Controllers
{
    /// <summary>Retrieves and searches Disqus comments stored in MongoDB, including SSE streaming variants.</summary>
    [Route("/api/comments")]
    public class CommentsController : Controller
    {
        private static readonly TimeSpan MaxRange = TimeSpan.FromDays(31);
        private const double MaxContextHours = 24;
        private const int MaxCommentDepth = 100;
        private readonly IMongoDao _mongoDao;
        private readonly IHttpContextAccessor _httpContextAccessor;

        public CommentsController(IMongoDao mongoDao, IHttpContextAccessor httpContextAccessor)
        {
            _mongoDao = mongoDao;
            _httpContextAccessor = httpContextAccessor;
        }

        /// <summary>Returns a single comment by its Disqus ID.</summary>
        /// <param name="commentId">Disqus comment ID.</param>
        [HttpGet("{commentId}")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentById([FromRoute] string commentId,
            CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetCommentAsync(commentId, cancellationToken);
            return new OkObjectResult(result);
        }


        /// <summary>Returns the most recent comments posted by a user.</summary>
        /// <param name="userId">Disqus user ID.</param>
        [HttpGet("last-by-user/{userId}")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetLastCommentsForUser([FromRoute] string userId,
            CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetLastCommentsForUserAsync(userId, cancellationToken);
            return new OkObjectResult(result);
        }

        /// <summary>Returns all comments posted by a user within a specific calendar hour.</summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="date">UTC date in <c>yyyy-MM-dd</c> format.</param>
        /// <param name="hour">UTC hour (0–23).</param>
        [HttpGet("by-user/{userId}/hour")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetUserCommentsInHour([FromRoute] string userId,
            [FromQuery] DateTime? date, [FromQuery] int? hour, CancellationToken cancellationToken)
        {
            if (date == null || hour is null or < 0 or > 23)
            {
                return BadRequest("date (yyyy-MM-dd) and hour (0-23) are required.");
            }

            var hourStart = DateTime.SpecifyKind(date.Value.Date.AddHours(hour.Value), DateTimeKind.Utc);
            var result = await _mongoDao.GetUserCommentsInHourAsync(cancellationToken, userId, hourStart);
            return new OkObjectResult(result);
        }

        /// <summary>Streams a user's recent comments as server-sent events (SSE).</summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="before">Opaque cursor returned by a previous call to continue from that position.</param>
        /// <param name="days">Trailing window in days to fetch (1–30, default 7).</param>
        [HttpGet("last-by-user-sse/{userId}")]
        public async Task GetLastCommentsForUserSse(CancellationToken cancellationToken, [FromRoute] string userId,
            [FromQuery] string before = null, [FromQuery] int days = 7)
        {
            var response = _httpContextAccessor?.HttpContext?.Response;
            ChronologyCursor beforeCursor = null;
            if (!string.IsNullOrEmpty(before) && !ChronologyCursor.TryParse(before, out beforeCursor))
            {
                response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }

            days = Math.Clamp(days, 1, 30);
            response.AddSseHeaders();
            var cursor = await _mongoDao.GetLastCommentsForUserCursorAsync(cancellationToken, userId,
                TimeSpan.FromDays(days), beforeCursor);
            await response.EventStream(cancellationToken, cursor, comment => comment);
            await response?.Body.FlushAsync(cancellationToken)!;
        }

        /// <summary>Returns a word-frequency map built from a user's recent comment messages.</summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="days">Trailing window in days (1–365, default 7).</param>
        /// <param name="hungarianStem">When <c>true</c>, applies Hungarian stemming before counting.</param>
        [HttpGet("by-user/{userId}/word-cloud")]
        public async Task<ActionResult<Dictionary<string, int>>> GetUserWordCloud([FromRoute] string userId,
            CancellationToken cancellationToken, [FromQuery] int days = 7, [FromQuery] bool hungarianStem = false)
        {
            days = Math.Clamp(days, 1, 365);
            using var cursor = await _mongoDao.GetLastCommentMessagesForUserCursorAsync(cancellationToken, userId,
                TimeSpan.FromDays(days));
            var counts = await WordCloudBuilder.CountAsync(cursor, hungarianStem, cancellationToken);
            return new OkObjectResult(counts);
        }

        /// <summary>Returns a user's comments posted within a UTC time range, newest first.</summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="from">Inclusive range start (ISO 8601, with offset).</param>
        /// <param name="to">Exclusive range end (ISO 8601, with offset).</param>
        /// <param name="limit">Maximum number of comments (1–1000, default 100).</param>
        [HttpGet("by-user/{userId}/range")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetUserCommentsInRange([FromRoute] string userId,
            [FromQuery] DateTimeOffset? from, [FromQuery] DateTimeOffset? to, [FromQuery] int limit = 100,
            CancellationToken cancellationToken = default)
        {
            if (!TryGetRange(from, to, out var fromUtc, out var toUtc, out var error))
            {
                return BadRequest(error);
            }

            limit = Math.Clamp(limit, 1, 1000);
            var result = await _mongoDao.GetUserCommentsInRangeAsync(cancellationToken, userId, fromUtc, toUtc, limit);
            return new OkObjectResult(result);
        }

        /// <summary>Returns how many comments a user posted within a UTC time range.</summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="from">Inclusive range start (ISO 8601, with offset).</param>
        /// <param name="to">Exclusive range end (ISO 8601, with offset).</param>
        [HttpGet("by-user/{userId}/count")]
        public async Task<ActionResult<long>> CountUserCommentsInRange([FromRoute] string userId,
            [FromQuery] DateTimeOffset? from, [FromQuery] DateTimeOffset? to,
            CancellationToken cancellationToken = default)
        {
            if (!TryGetRange(from, to, out var fromUtc, out var toUtc, out var error))
            {
                return BadRequest(error);
            }

            var count = await _mongoDao.CountUserCommentsInRangeAsync(cancellationToken, userId, fromUtc, toUtc);
            return new OkObjectResult(count);
        }

        /// <summary>Returns a word-frequency map built from a user's comment messages within a UTC time range.</summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="from">Inclusive range start (ISO 8601, with offset).</param>
        /// <param name="to">Exclusive range end (ISO 8601, with offset).</param>
        /// <param name="hungarianStem">When <c>true</c>, applies Hungarian stemming before counting.</param>
        [HttpGet("by-user/{userId}/word-cloud/range")]
        public async Task<ActionResult<Dictionary<string, int>>> GetUserWordCloudInRange([FromRoute] string userId,
            [FromQuery] DateTimeOffset? from, [FromQuery] DateTimeOffset? to, [FromQuery] bool hungarianStem = false,
            CancellationToken cancellationToken = default)
        {
            if (!TryGetRange(from, to, out var fromUtc, out var toUtc, out var error))
            {
                return BadRequest(error);
            }

            using var cursor = await _mongoDao.GetUserCommentMessagesInRangeCursorAsync(cancellationToken, userId,
                fromUtc, toUtc);
            var counts = await WordCloudBuilder.CountAsync(cursor, hungarianStem, cancellationToken);
            return new OkObjectResult(counts);
        }

        /// <summary>
        /// Sliding-window word cloud: the cloud of the trailing <paramref name="days"/> days (including today, UTC)
        /// plus one per-day diff for every step the window slides back in time. The window slides back one day at a
        /// time: <c>delta = words(day entering the window) − words(day leaving it)</c>. One DB pass covers it all.
        /// </summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="days">Window length in days (1–365, default 5).</param>
        /// <param name="maxOffsetDays">How far back the window may slide (0 to 365 − days; default and cap: 365 − days).</param>
        /// <param name="hungarianStem">When <c>true</c>, applies Hungarian stemming before counting.</param>
        [HttpGet("by-user/{userId}/word-cloud/sliding")]
        public async Task<ActionResult<SlidingWordCloud>> GetUserSlidingWordCloud([FromRoute] string userId,
            [FromQuery] int days = 5, [FromQuery] int? maxOffsetDays = null, [FromQuery] bool hungarianStem = false,
            CancellationToken cancellationToken = default)
        {
            const int maxHistoryDays = 365;
            if (days < 1 || days > maxHistoryDays)
            {
                return BadRequest($"days must be between 1 and {maxHistoryDays}.");
            }

            var maxAllowedOffset = maxHistoryDays - days;
            var maxOffset = maxOffsetDays ?? maxAllowedOffset;
            if (maxOffset < 0 || maxOffset > maxAllowedOffset)
            {
                return BadRequest($"maxOffsetDays must be between 0 and {maxAllowedOffset} for days={days}.");
            }

            // The window ends at the start of tomorrow (UTC) so today is included; day 0 is today.
            var endUtc = DateTime.UtcNow.Date.AddDays(1);
            var totalDays = days + maxOffset;
            using var cursor = await _mongoDao.GetUserCommentTimesAndMessagesInRangeCursorAsync(cancellationToken,
                userId, endUtc.AddDays(-totalDays), endUtc);
            var perDay = await WordCloudBuilder.CountPerDayAsync(cursor, endUtc, totalDays, hungarianStem,
                cancellationToken);

            var initial = new Dictionary<string, int>(StringComparer.Ordinal);
            for (var i = 0; i < days; i++)
            {
                foreach (var (word, count) in perDay[i])
                {
                    initial[word] = initial.GetValueOrDefault(word) + count;
                }
            }

            // Sliding from offset k to k+1 drops day k and takes in day k+days.
            var steps = new List<SlidingWordCloudStep>(maxOffset);
            for (var k = 0; k < maxOffset; k++)
            {
                steps.Add(new SlidingWordCloudStep(k + 1, WordCloudBuilder.Diff(perDay[k + days], perDay[k])));
            }

            return new OkObjectResult(new SlidingWordCloud(endUtc, days, initial, steps));
        }

        /// <summary>Returns the ancestors of a comment, ordered from the top-level root down to its direct parent.</summary>
        /// <param name="commentId">Disqus comment ID.</param>
        [HttpGet("{commentId}/parents")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentParents([FromRoute] string commentId,
            CancellationToken cancellationToken = default)
        {
            var comment = await _mongoDao.GetCommentAsync(commentId, cancellationToken);
            if (comment is null)
            {
                return NotFound();
            }

            var parents = new List<Comment>();
            var visited = new HashSet<string> { commentId };
            var parentId = comment.ParentCommentId;
            while (!string.IsNullOrEmpty(parentId) && parents.Count < MaxCommentDepth && visited.Add(parentId))
            {
                var parent = await _mongoDao.GetCommentAsync(parentId, cancellationToken);
                if (parent is null)
                {
                    break;
                }

                parents.Add(parent);
                parentId = parent.ParentCommentId;
            }

            parents.Reverse();
            return new OkObjectResult(parents);
        }

        /// <summary>Returns every reply below a comment (the answer chain), ordered by time.</summary>
        /// <param name="commentId">Disqus comment ID.</param>
        /// <param name="limit">Maximum number of replies (1–1000, default 500).</param>
        [HttpGet("{commentId}/replies")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentReplies([FromRoute] string commentId,
            [FromQuery] int limit = 500, CancellationToken cancellationToken = default)
        {
            var comment = await _mongoDao.GetCommentAsync(commentId, cancellationToken);
            if (comment is null)
            {
                return NotFound();
            }

            limit = Math.Clamp(limit, 1, 1000);
            var replies = new List<Comment>();
            var threadId = comment.ThreadBody?.ThreadId;
            if (string.IsNullOrEmpty(threadId))
            {
                return new OkObjectResult(replies);
            }

            var visited = new HashSet<string> { commentId };
            var frontier = new List<string> { commentId };
            for (var depth = 0; depth < MaxCommentDepth && frontier.Count > 0 && replies.Count < limit; depth++)
            {
                var found = await _mongoDao.GetRepliesToCommentsAsync(threadId, frontier, limit - replies.Count,
                    cancellationToken);
                frontier = new List<string>();
                foreach (var reply in found)
                {
                    var replyId = reply.CommentBody.DisqusId;
                    if (visited.Add(replyId))
                    {
                        replies.Add(reply);
                        frontier.Add(replyId);
                    }
                }
            }

            replies.Sort((a, b) => a.CommentBody.Time.CompareTo(b.CommentBody.Time));
            return new OkObjectResult(replies);
        }

        /// <summary>Returns comments from the same thread posted within ±<paramref name="hours"/> of a comment, ordered by time.</summary>
        /// <param name="commentId">Disqus comment ID.</param>
        /// <param name="hours">Window on each side of the comment time (0–24, default 1).</param>
        /// <param name="limit">Maximum number of comments (1–1000, default 200).</param>
        [HttpGet("{commentId}/thread-context")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentThreadContext([FromRoute] string commentId,
            [FromQuery] double hours = 1, [FromQuery] int limit = 200, CancellationToken cancellationToken = default)
        {
            var comment = await _mongoDao.GetCommentAsync(commentId, cancellationToken);
            if (comment is null)
            {
                return NotFound();
            }

            var threadId = comment.ThreadBody?.ThreadId;
            if (string.IsNullOrEmpty(threadId))
            {
                return new OkObjectResult(new List<Comment>());
            }

            var window = TimeSpan.FromHours(Math.Clamp(hours, 0, MaxContextHours));
            var time = comment.CommentBody.Time;
            var context = await _mongoDao.GetThreadCommentsInRangeAsync(threadId, time - window, time + window,
                Math.Clamp(limit, 1, 1000), cancellationToken);
            return new OkObjectResult(context);
        }

        /// <summary>Returns comments posted across all forums within the last <paramref name="lastSec"/> seconds (max 60).</summary>
        /// <param name="lastSec">Trailing window in seconds (clamped to 0–60, default 60).</param>
        [HttpGet("recent")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetRecentComments(CancellationToken cancellationToken,
            [FromQuery] int lastSec = 60)
        {
            lastSec = lastSec > 60 ? 60 : lastSec < 0 ? 60 : lastSec;
            var result = await _mongoDao.QueryAllCommentsAsync(cancellationToken, TimeSpan.FromSeconds(lastSec));
            return new OkObjectResult(result);
        }

        /// <summary>Streams comment search results as server-sent events (SSE).</summary>
        /// <param name="contains">Whether matches require <c>AND</c> (all texts) or <c>OR</c> (any text).</param>
        /// <param name="userIds">Optional set of Disqus user IDs to restrict results to.</param>
        /// <param name="forumIds">Optional set of forum IDs to restrict results to.</param>
        /// <param name="texts">List of text fragments to search for.</param>
        /// <param name="limit">Maximum number of results (default 100).</param>
        /// <param name="before">Opaque pagination cursor from a previous call.</param>
        [HttpGet("search-v2-sse/{contains}")]
        public async Task SearchCommentsV2Sse(CancellationToken cancellationToken, [FromQuery] HashSet<string> userIds,
            [FromQuery] HashSet<string> forumIds,
            [FromQuery] List<string> texts,
            [FromQuery] int limit = 100, [FromQuery] string before = null,
            [FromRoute] CommentSearchTextContains contains = CommentSearchTextContains.AND)
        {
            var response = _httpContextAccessor.HttpContext?.Response;
            ChronologyCursor beforeCursor = null;
            if (!string.IsNullOrEmpty(before) && !ChronologyCursor.TryParse(before, out beforeCursor))
            {
                response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }

            response.AddSseHeaders();
            await SearchComments(cancellationToken, response, contains,
                userIds, forumIds, texts, limit, beforeCursor);
            await response?.Body.FlushAsync(cancellationToken)!;
        }

        /// <summary>Returns regorded (re-posted) comments from the trailing window.</summary>
        /// <param name="days">Trailing window in days (default 14).</param>
        /// <param name="forumId">Optional forum filter.</param>
        /// <param name="limit">Maximum number of results; 0 means no limit.</param>
        /// <param name="offset">Pagination offset.</param>
        [HttpGet("last-regorings")]
        public async Task<IEnumerable<Comment>> GetLastRegorings(CancellationToken cancellationToken,
            [FromQuery] long days = 14, [FromQuery] string forumId = null,
            [FromQuery] int limit = 0, [FromQuery] int offset = 0)
        {
            var timeSpan = TimeSpan.FromDays(days);
            return await _mongoDao.GetLatestRegoringsAsync(cancellationToken, timeSpan, forumId, limit, offset);
        }

        /// <summary>Streams regorded comments from the trailing window as server-sent events (SSE).</summary>
        [HttpGet("last-regorings/stream")]
        public async Task GetLastRegoringsStream(CancellationToken cancellationToken,
            [FromQuery] long days = 14, [FromQuery] string forumId = null,
            [FromQuery] int limit = 0, [FromQuery] int offset = 0)
        {
            var response = _httpContextAccessor.HttpContext?.Response;
            response.AddSseHeaders();
            var cursor = await _mongoDao.GetLatestRegoringsCursorAsync(cancellationToken,
                TimeSpan.FromDays(days), forumId, limit, offset);
            await response.EventStream(cancellationToken, cursor, comment => comment);
            await response?.Body.FlushAsync(cancellationToken)!;
        }

        /// <summary>Returns all regorded comments attributed to a specific user.</summary>
        /// <param name="userId">Disqus user ID.</param>
        [HttpGet("last-regorings/{userId}")]
        public async Task<List<Comment>> GetRegoringsByUserId(CancellationToken cancellationToken,
            [FromRoute] string userId)
        {
            return await _mongoDao.GetRegoringsByUserAsync(cancellationToken, userId);
        }

        /// <summary>Streams regorded comments for a specific user as server-sent events (SSE).</summary>
        /// <param name="userId">Disqus user ID.</param>
        [HttpGet("last-regorings/{userId}/stream")]
        public async Task GetRegoringsByUserIdStream(CancellationToken cancellationToken,
            [FromRoute] string userId)
        {
            var response = _httpContextAccessor.HttpContext?.Response;
            response.AddSseHeaders();
            var cursor = await _mongoDao.GetRegoringsByUserCursorAsync(cancellationToken, userId);
            await response.EventStream(cancellationToken, cursor, comment => comment);
            await response?.Body.FlushAsync(cancellationToken)!;
        }
        

        private async Task SearchComments(CancellationToken cancellationToken, HttpResponse response,
            CommentSearchTextContains contains,
            HashSet<string> userIds, HashSet<string> forumIds, List<string> texts,
            int limit = 100, ChronologyCursor before = null)
        {
            var cursor = await _mongoDao.SearchCommentsCursored(cancellationToken, contains,
                userIds, forumIds, texts, limit, before);
            await response.EventStream(cancellationToken, cursor, comment => comment);
        }

        private static bool TryGetRange(DateTimeOffset? from, DateTimeOffset? to, out DateTime fromUtc,
            out DateTime toUtc, out string error)
        {
            fromUtc = default;
            toUtc = default;
            error = null;
            if (from is not { } fromValue || to is not { } toValue)
            {
                error = "from and to (ISO 8601 date-times) are required.";
                return false;
            }

            if (fromValue >= toValue)
            {
                error = "from must be earlier than to.";
                return false;
            }

            if (toValue - fromValue > MaxRange)
            {
                error = $"The range must not exceed {MaxRange.TotalDays} days.";
                return false;
            }

            fromUtc = fromValue.UtcDateTime;
            toUtc = toValue.UtcDateTime;
            return true;
        }
    }
}
