using System;
using System.Collections.Generic;
using System.Linq;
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
    /// <summary>Provides vote statistics, troll rankings, user vote summaries, engagement relations, and vote timelines.</summary>
    [Route("/api/votes")]
    public class VotesController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public VotesController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


        /// <summary>Returns the most-upvoted comments across all forums over the trailing window.</summary>
        /// <param name="hours">Trailing window in hours (default 24).</param>
        /// <param name="limit">Maximum number of results (default 100).</param>
        [HttpGet("most-upvoted")]
        public async Task<List<Comment>> GetVoteStatisticsForComment(CancellationToken cancellationToken,
            [FromQuery] int hours = 24, [FromQuery] int limit = 100)
        {
            return await _mongoDao.GetMostUpvotedCommentsAsync(cancellationToken, TimeSpan.FromHours(hours), limit);
        }
        
        /// <summary>Returns users ranked by the number of downvotes their comments received over the trailing window.</summary>
        /// <param name="hours">Trailing window in hours (default 6).</param>
        [HttpGet("top-trolls")]
        public async Task<List<TrollInformation>> GetTopTrolls(CancellationToken cancellationToken,
            [FromQuery] int hours = 6)
        {
            return await _mongoDao.GetTopTrollsAsync(cancellationToken, TimeSpan.FromHours(hours));
        }

        /// <summary>
        /// Returns the upvotes/downvotes received and given by a single user over a trailing window.
        /// </summary>
        /// <param name="userId">Disqus user id to summarise.</param>
        /// <param name="daysBack">Size of the trailing window in days (defaults to 7).</param>
        [HttpGet("user-summary")]
        public async Task<UserVoteSummary> GetUserVoteSummary(CancellationToken cancellationToken,
            [FromQuery] string userId, [FromQuery] int daysBack = 7)
        {
            return await _mongoDao.GetUserVoteSummaryAsync(cancellationToken, userId, TimeSpan.FromDays(daysBack));
        }

        /// <summary>
        /// Returns what a user upvoted and/or downvoted on comments posted in a window: totals, the authors, forums
        /// and threads voted on most, a timeline, and the newest voted comments. Votes carry no time of their own, so
        /// the window is applied to the post time of the comments. The chat's <c>userVotes</c> block carries these
        /// parameters (see <c>apps/chat/docs/chat-user-votes.md</c>).
        /// </summary>
        /// <param name="userId">Disqus user ID of the voter.</param>
        /// <param name="vote"><c>all</c> (default), <c>up</c> or <c>down</c>.</param>
        /// <param name="from">Inclusive window start (ISO 8601). Use either from (and optionally to) or lastHours.</param>
        /// <param name="to">Exclusive window end (ISO 8601). Defaults to now.</param>
        /// <param name="lastHours">Look back this many hours from now (default 24 when no from is given).</param>
        /// <param name="limit">Maximum number of voted comments to return (0-200, default 50).</param>
        [HttpGet("user-votes")]
        public async Task<ActionResult<UserVotesResponse>> GetUserVotes(CancellationToken cancellationToken,
            [FromQuery] string userId, [FromQuery] string vote = "all", [FromQuery] string from = null,
            [FromQuery] string to = null, [FromQuery] double? lastHours = null, [FromQuery] int limit = 50)
        {
            if (ValidateVoteQuery(userId, vote, lastHours, from, to, out var upvotes, out var start, out var end)
                is { } invalid)
            {
                return invalid;
            }

            var votes = await _mongoDao.GetUserVotesCastAsync(userId.Trim(), start, end, upvotes,
                Math.Clamp(limit, 0, 200), cancellationToken);
            var byId = await LoadCommentsAsync(votes.Comments.Select(c => c.CommentId), cancellationToken);
            var comments = votes.Comments
                .Where(c => c.CommentId != null && byId.ContainsKey(c.CommentId))
                .Select(c => new UserVoteComment(c.Vote, byId[c.CommentId]))
                .ToList();
            return new UserVotesResponse(votes.UserId, votes.From, votes.To, votes.Vote, votes.Upvotes,
                votes.Downvotes, votes.AuthorCount, votes.Authors, votes.Forums, votes.Threads, votes.BucketHours,
                votes.Timeline, comments, votes.CommentsTruncated);
        }

        /// <summary>
        /// Returns the votes a user's comments posted in a window received: totals, the voters, forums and threads
        /// with the most votes, a timeline, and the newest voted comments. The chat's <c>userVotesReceived</c> block
        /// carries these parameters (see <c>apps/chat/docs/chat-user-votes.md</c>).
        /// </summary>
        /// <param name="userId">Disqus user ID of the author.</param>
        /// <param name="vote"><c>all</c> (default), <c>up</c> or <c>down</c>.</param>
        /// <param name="from">Inclusive window start (ISO 8601). Use either from (and optionally to) or lastHours.</param>
        /// <param name="to">Exclusive window end (ISO 8601). Defaults to now.</param>
        /// <param name="lastHours">Look back this many hours from now (default 24 when no from is given).</param>
        /// <param name="limit">Maximum number of voted comments to return (0-200, default 50).</param>
        [HttpGet("user-votes-received")]
        public async Task<ActionResult<UserVotesReceivedResponse>> GetUserVotesReceived(
            CancellationToken cancellationToken, [FromQuery] string userId, [FromQuery] string vote = "all",
            [FromQuery] string from = null, [FromQuery] string to = null, [FromQuery] double? lastHours = null,
            [FromQuery] int limit = 50)
        {
            if (ValidateVoteQuery(userId, vote, lastHours, from, to, out var upvotes, out var start, out var end)
                is { } invalid)
            {
                return invalid;
            }

            var votes = await _mongoDao.GetUserVotesReceivedAsync(userId.Trim(), start, end, upvotes,
                Math.Clamp(limit, 0, 200), cancellationToken);
            var byId = await LoadCommentsAsync(votes.Comments.Select(c => c.CommentId), cancellationToken);
            var comments = votes.Comments
                .Where(c => c.CommentId != null && byId.ContainsKey(c.CommentId))
                .Select(c => new ReceivedVoteCommentView(c.Upvotes, c.Downvotes, byId[c.CommentId]))
                .ToList();
            return new UserVotesReceivedResponse(votes.UserId, votes.From, votes.To, votes.Vote, votes.Upvotes,
                votes.Downvotes, votes.CommentCount, votes.VoterCount, votes.Voters, votes.Forums, votes.Threads,
                votes.BucketHours, votes.Timeline, comments, votes.CommentsTruncated);
        }

        /// <summary>
        /// Returns the votes a user gave and received on comments posted in a window, side by side: totals of both
        /// directions, the users the most votes were exchanged with, and a timeline. The chat's
        /// <c>userVoteBalances</c> block carries these parameters (see <c>apps/chat/docs/chat-user-votes.md</c>).
        /// </summary>
        /// <param name="userId">Disqus user ID.</param>
        /// <param name="vote"><c>all</c> (default), <c>up</c> or <c>down</c>.</param>
        /// <param name="from">Inclusive window start (ISO 8601). Use either from (and optionally to) or lastHours.</param>
        /// <param name="to">Exclusive window end (ISO 8601). Defaults to now.</param>
        /// <param name="lastHours">Look back this many hours from now (default 24 when no from is given).</param>
        [HttpGet("user-vote-balance")]
        public async Task<ActionResult<UserVoteBalance>> GetUserVoteBalance(CancellationToken cancellationToken,
            [FromQuery] string userId, [FromQuery] string vote = "all", [FromQuery] string from = null,
            [FromQuery] string to = null, [FromQuery] double? lastHours = null)
        {
            if (ValidateVoteQuery(userId, vote, lastHours, from, to, out var upvotes, out var start, out var end)
                is { } invalid)
            {
                return invalid;
            }

            return await _mongoDao.GetUserVoteBalanceAsync(userId.Trim(), start, end, upvotes, cancellationToken);
        }

        // The checks of the user vote endpoints; null when the query is valid.
        private ActionResult ValidateVoteQuery(string userId, string vote, double? lastHours, string from, string to,
            out bool? upvotes, out DateTimeOffset start, out DateTimeOffset end)
        {
            start = end = default;
            upvotes = null;
            if (string.IsNullOrWhiteSpace(userId))
            {
                return BadRequest("userId is required.");
            }

            if (!MongoDaoExtensions.TryParseVoteFilter(vote, out upvotes))
            {
                return BadRequest("vote must be all, up or down.");
            }

            try
            {
                (start, end) = TimeRange.Resolve(lastHours, from, to);
            }
            catch (ArgumentException exception)
            {
                return BadRequest(exception.Message);
            }

            return null;
        }

        // The listed comments in one query, by Disqus ID.
        private async Task<Dictionary<string, Comment>> LoadCommentsAsync(IEnumerable<string> commentIds,
            CancellationToken cancellationToken)
        {
            var ids = commentIds.Where(id => id != null).Distinct().ToList();
            return (await _mongoDao.GetCommentsByIdsAsync(ids, cancellationToken))
                .Where(c => c.CommentBody?.DisqusId != null)
                .GroupBy(c => c.CommentBody.DisqusId)
                .ToDictionary(g => g.Key, g => g.First());
        }

        /// <summary>
        /// Returns every engagement relation (votes voter → author, and replies replier → parent author)
        /// between users in a forum over a trailing window.
        /// </summary>
        /// <param name="forumId">Forum to summarise.</param>
        /// <param name="daysBack">Size of the trailing window in days (defaults to 7).</param>
        [HttpGet("forum-relations")]
        public async Task<ForumEngagementRelations> GetForumEngagementRelations(CancellationToken cancellationToken,
            [FromQuery] string forumId, [FromQuery] int daysBack = 7)
        {
            return await _mongoDao.GetForumEngagementRelationsAsync(cancellationToken, forumId,
                TimeSpan.FromDays(daysBack));
        }

        /// <summary>
        /// Returns a merged, time-ordered stream of vote and comment events over a trailing window, so a
        /// client can replay activity along an elapsed-time slider. Votes are unique per (comment, user)
        /// and retracted votes are absent (see <see cref="IMongoDao.AppendVoteAsync"/>).
        /// </summary>
        /// <param name="forumId">Optional forum to scope to; omit for all forums.</param>
        /// <param name="minutes">Size of the trailing window in minutes (defaults to 1440 = 24h).</param>
        [HttpGet("timeline")]
        public async Task<VoteTimeline> GetVoteTimeline(CancellationToken cancellationToken,
            [FromQuery] string forumId = null, [FromQuery] int minutes = 1440)
        {
            return await _mongoDao.GetVoteTimelineAsync(cancellationToken, forumId,
                TimeSpan.FromMinutes(minutes));
        }
    }
}