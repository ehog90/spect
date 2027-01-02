using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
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
        private const int MaxCommentsByIds = 1000;
        private const int MaxPlacesHours = 31 * 24;
        private const int MaxLocatedComments = 2000;
        private const int MaxUserLocatedComments = 500;
        private const int MaxPlaceZoom = 18;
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


        /// <summary>
        /// Returns the comments with these Disqus IDs, in the order the IDs were given. Unknown IDs are skipped, and an
        /// ID given twice returns its comment once. At most <c>1000</c> distinct IDs. A POST, because of the many IDs.
        /// </summary>
        /// <param name="request">Body <c>{ "commentIds": ["…", "…"] }</c>.</param>
        [HttpPost("by-ids")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentsByIds(
            [FromBody] BulkCommentsRequest request, CancellationToken cancellationToken)
        {
            var distinct = (request?.CommentIds ?? Enumerable.Empty<string>()).Select(id => id?.Trim())
                .Where(id => !string.IsNullOrEmpty(id)).Distinct(StringComparer.Ordinal).ToList();
            if (distinct.Count == 0)
            {
                return BadRequest("Give at least one comment ID: { \"commentIds\": [\"...\"] }");
            }

            if (distinct.Count > MaxCommentsByIds)
            {
                return BadRequest($"At most {MaxCommentsByIds} comment IDs per request.");
            }

            var comments = await _mongoDao.GetCommentsByIdsAsync(distinct, cancellationToken);
            var byId = comments.Where(comment => comment.CommentBody?.DisqusId != null)
                .GroupBy(comment => comment.CommentBody.DisqusId).ToDictionary(group => group.Key, group => group.First());
            return new OkObjectResult(distinct.Where(byId.ContainsKey).Select(id => byId[id]).ToList());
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

            var counts = await _mongoDao.GetUserWordCloudInRangeAsync(userId, fromUtc, toUtc, hungarianStem,
                cancellationToken);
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

            var cloud = await _mongoDao.GetUserSlidingWordCloudAsync(userId, days, maxOffset, hungarianStem,
                cancellationToken);
            return new OkObjectResult(cloud);
        }

        /// <summary>Returns the ancestors of a comment, ordered from the top-level root down to its direct parent.</summary>
        /// <param name="commentId">Disqus comment ID.</param>
        [HttpGet("{commentId}/parents")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentParents([FromRoute] string commentId,
            CancellationToken cancellationToken = default)
        {
            var parents = await _mongoDao.GetCommentParentsAsync(commentId, cancellationToken);
            return parents is null ? NotFound() : new OkObjectResult(parents);
        }

        /// <summary>Returns every reply below a comment (the answer chain), ordered by time.</summary>
        /// <param name="commentId">Disqus comment ID.</param>
        /// <param name="limit">Maximum number of replies (1–1000, default 500).</param>
        [HttpGet("{commentId}/replies")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentReplies([FromRoute] string commentId,
            [FromQuery] int limit = 500, CancellationToken cancellationToken = default)
        {
            var replies = await _mongoDao.GetCommentRepliesAsync(commentId, Math.Clamp(limit, 1, 1000),
                cancellationToken);
            return replies is null ? NotFound() : new OkObjectResult(replies);
        }

        /// <summary>Returns comments from the same thread posted within ±<paramref name="hours"/> of a comment, ordered by time.</summary>
        /// <param name="commentId">Disqus comment ID.</param>
        /// <param name="hours">Window on each side of the comment time (0–24, default 1).</param>
        /// <param name="limit">Maximum number of comments (1–1000, default 200).</param>
        [HttpGet("{commentId}/thread-context")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetCommentThreadContext([FromRoute] string commentId,
            [FromQuery] double hours = 1, [FromQuery] int limit = 200, CancellationToken cancellationToken = default)
        {
            var window = TimeSpan.FromHours(Math.Clamp(hours, 0, MaxContextHours));
            var context = await _mongoDao.GetCommentThreadContextAsync(commentId, window,
                Math.Clamp(limit, 1, 1000), cancellationToken);
            return context is null ? NotFound() : new OkObjectResult(context);
        }

        /// <summary>
        /// Returns the comments of the last <paramref name="hours"/> in which the geolocation step of
        /// spect-ai-pipeline found a place, with their <c>geo</c>, newest first.
        /// </summary>
        /// <param name="forumIds">Forums to restrict the comments to; none: every forum.</param>
        /// <param name="hours">How far back, 1 to 744 (31 days); default 24.</param>
        /// <param name="limit">Maximum number of comments, 1 to 2000; default 1000.</param>
        /// <param name="minZoom">Only places at least this precise, 0 to 18 (see <see cref="MinZoomError"/>).</param>
        /// <returns>200 with the comments; 400 for a value out of range.</returns>
        [HttpGet("places")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetLocatedComments(CancellationToken cancellationToken,
            [FromQuery] HashSet<string> forumIds, [FromQuery] int hours = 24, [FromQuery] int limit = 1000,
            [FromQuery] int minZoom = 0)
        {
            if (MinZoomError(minZoom) is { } minZoomError)
            {
                return minZoomError;
            }

            if (hours is < 1 or > MaxPlacesHours)
            {
                return new BadRequestObjectResult($"hours must be between 1 and {MaxPlacesHours}.");
            }

            if (limit is < 1 or > MaxLocatedComments)
            {
                return new BadRequestObjectResult($"limit must be between 1 and {MaxLocatedComments}.");
            }

            var from = DateTime.UtcNow.AddHours(-hours);
            return await _mongoDao.GetLocatedCommentsAsync(forumIds ?? new HashSet<string>(), from, limit, minZoom,
                cancellationToken);
        }

        /// <summary>
        /// 400 for a <c>minZoom</c> out of range, else null. <c>minZoom</c> keeps only the places at least that precise
        /// (3 country … 18 building): geocoded, not approximate, with at least that zoom. A comment with none of them is
        /// left out, and the limit counts only the comments kept. 0 (the default): every geocoded place.
        /// </summary>
        public static BadRequestObjectResult MinZoomError(int minZoom) =>
            minZoom is < 0 or > MaxPlaceZoom
                ? new BadRequestObjectResult($"minZoom must be between 0 and {MaxPlaceZoom}.")
                : null;

        /// <summary>
        /// Returns the user's newest comments in which the geolocation step of spect-ai-pipeline found a place, with
        /// their <c>geo</c>.
        /// </summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="limit">Maximum number of comments, 1 to 500; default 50.</param>
        /// <param name="minZoom">Only places at least this precise, 0 to 18 (see <see cref="MinZoomError"/>).</param>
        /// <returns>200 with the comments, newest first; 400 for a value out of range.</returns>
        [HttpGet("by-user/{userId}/places")]
        public async Task<ActionResult<IEnumerable<Comment>>> GetUserLocatedComments([FromRoute] string userId,
            CancellationToken cancellationToken, [FromQuery] int limit = 50, [FromQuery] int minZoom = 0)
        {
            if (MinZoomError(minZoom) is { } minZoomError)
            {
                return minZoomError;
            }

            if (limit is < 1 or > MaxUserLocatedComments)
            {
                return new BadRequestObjectResult($"limit must be between 1 and {MaxUserLocatedComments}.");
            }

            return await _mongoDao.GetUserLocatedCommentsAsync(userId, limit, minZoom, cancellationToken);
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
        /// <param name="contains">Whether matches require <c>AND</c> (all texts) or <c>OR</c> (any text). Optional; only applies to <paramref name="texts"/>.</param>
        /// <param name="userIds">Optional set of Disqus user IDs to restrict results to.</param>
        /// <param name="forumIds">Optional set of forum IDs to restrict results to.</param>
        /// <param name="texts">List of text fragments to search for, as regular expressions.</param>
        /// <param name="query">
        /// Boolean text query as a URL-encoded JSON object: <c>{"contains":"adó"}</c>, <c>{"not":…}</c>,
        /// <c>{"and":[…]}</c> or <c>{"or":[…]}</c>, nested freely, for example
        /// <c>{"and":[{"or":[{"contains":"adó"},{"contains":"járulék"}]},{"not":{"contains":"nyugdíj"}}]}</c>. A single term is
        /// a complete query. Terms are plain text. It is validated and normalised before the database is queried.
        /// Cannot be combined with <paramref name="texts"/>. An empty query (<c>{}</c>, <c>null</c>) is no text
        /// condition. Without any condition the endpoint streams the newest comments of all forums.
        /// </param>
        /// <param name="limit">Maximum number of results (default 100).</param>
        /// <param name="before">Opaque pagination cursor from a previous call.</param>
        [HttpGet("search-v2-sse/{contains?}")]
        public async Task SearchCommentsV2Sse(CancellationToken cancellationToken, [FromQuery] HashSet<string> userIds,
            [FromQuery] HashSet<string> forumIds,
            [FromQuery] List<string> texts,
            [FromQuery] int limit = 100, [FromQuery] string before = null,
            [FromRoute] CommentSearchTextContains contains = CommentSearchTextContains.AND,
            [FromQuery] string query = null)
        {
            var response = _httpContextAccessor.HttpContext?.Response;
            ChronologyCursor beforeCursor = null;
            if (!string.IsNullOrEmpty(before) && !ChronologyCursor.TryParse(before, out beforeCursor))
            {
                response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }

            // No condition at all lists the newest comments of all forums.
            CommentTextQuery textQuery = null;
            var error = !string.IsNullOrWhiteSpace(query)
                ? ValidateQuery(query, texts, userIds, forumIds, out textQuery)
                : null;
            if (error != null)
            {
                response.StatusCode = StatusCodes.Status400BadRequest;
                await response.WriteAsync(error, cancellationToken);
                return;
            }

            response.AddSseHeaders();
            await SearchComments(cancellationToken, response, contains,
                userIds, forumIds, texts, limit, beforeCursor, textQuery);
            await response?.Body.FlushAsync(cancellationToken)!;
        }

        /// <summary>Streams regoring search results as server-sent events (SSE). Same parameters and rules as <c>search-v2-sse</c>, over the regorings.</summary>
        /// <param name="contains">Whether matches require <c>AND</c> (all texts) or <c>OR</c> (any text). Optional; only applies to <paramref name="texts"/>.</param>
        /// <param name="userIds">Optional set of Disqus user IDs to restrict results to.</param>
        /// <param name="forumIds">Optional set of forum IDs to restrict results to.</param>
        /// <param name="texts">List of text fragments to search for, as regular expressions.</param>
        /// <param name="query">
        /// Boolean text query as a URL-encoded JSON object: <c>{"contains":"adó"}</c>, <c>{"not":…}</c>,
        /// <c>{"and":[…]}</c> or <c>{"or":[…]}</c>, nested freely, for example
        /// <c>{"and":[{"or":[{"contains":"adó"},{"contains":"járulék"}]},{"not":{"contains":"nyugdíj"}}]}</c>. A single term is
        /// a complete query. Terms are plain text. It is validated and normalised before the database is queried.
        /// Cannot be combined with <paramref name="texts"/>. An empty query (<c>{}</c>, <c>null</c>) is no text
        /// condition. Without any condition the endpoint streams the newest regorings of all forums.
        /// </param>
        /// <param name="limit">Maximum number of results (default 100).</param>
        /// <param name="before">Opaque pagination cursor from a previous call.</param>
        [HttpGet("search-regorings-sse/{contains?}")]
        public async Task SearchRegoringsSse(CancellationToken cancellationToken, [FromQuery] HashSet<string> userIds,
            [FromQuery] HashSet<string> forumIds,
            [FromQuery] List<string> texts,
            [FromQuery] int limit = 100, [FromQuery] string before = null,
            [FromRoute] CommentSearchTextContains contains = CommentSearchTextContains.AND,
            [FromQuery] string query = null)
        {
            var response = _httpContextAccessor.HttpContext?.Response;
            ChronologyCursor beforeCursor = null;
            if (!string.IsNullOrEmpty(before) && !ChronologyCursor.TryParse(before, out beforeCursor))
            {
                response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }

            // No condition at all lists the newest comments of all forums.
            CommentTextQuery textQuery = null;
            var error = !string.IsNullOrWhiteSpace(query)
                ? ValidateQuery(query, texts, userIds, forumIds, out textQuery)
                : null;
            if (error != null)
            {
                response.StatusCode = StatusCodes.Status400BadRequest;
                await response.WriteAsync(error, cancellationToken);
                return;
            }

            response.AddSseHeaders();
            var cursor = await _mongoDao.SearchRegoringsCursored(cancellationToken, contains,
                userIds, forumIds, texts, limit, beforeCursor, textQuery: textQuery);
            await response.EventStream(cancellationToken, cursor, comment => comment);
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
            int limit = 100, ChronologyCursor before = null, CommentTextQuery textQuery = null)
        {
            var cursor = await _mongoDao.SearchCommentsCursored(cancellationToken, contains,
                userIds, forumIds, texts, limit, before, textQuery: textQuery);
            await response.EventStream(cancellationToken, cursor, comment => comment);
        }

        /// <summary>
        /// Reads, validates and normalises the JSON <paramref name="query"/>; returns the reason it is rejected, or
        /// null. An empty query (<c>{}</c>, <c>null</c>, an empty <c>and</c> / <c>or</c>) is no text condition.
        /// </summary>
        private static string ValidateQuery(string query, List<string> texts, HashSet<string> userIds,
            HashSet<string> forumIds, out CommentTextQuery textQuery)
        {
            textQuery = null;
            return CommentSearchCriteria.TryParseQuery(query, out var node, out var error) &&
                   CommentSearchCriteria.TryResolveQuery(node, texts.Count > 0,
                       userIds.Count > 0 || forumIds.Count > 0, out textQuery, out error)
                ? null
                : error;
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
