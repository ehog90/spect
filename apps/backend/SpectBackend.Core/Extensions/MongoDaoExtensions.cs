using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using MongoDB.Driver;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Extensions
{
    /// <summary>Composite queries built on <see cref="IMongoDao"/>, shared by the API and the MCP server.</summary>
    public static class MongoDaoExtensions
    {
        /// <summary>Upper bound on reply depth when walking a comment tree up or down; guards against cycles.</summary>
        public const int MaxCommentDepth = 100;

        /// <summary>
        /// The ancestors of a comment, ordered from the top-level root down to its direct parent.
        /// Null when the comment does not exist.
        /// </summary>
        public static async Task<List<Comment>> GetCommentParentsAsync(this IMongoDao mongoDao, string commentId,
            CancellationToken cancellationToken = default)
        {
            var comment = await mongoDao.GetCommentAsync(commentId, cancellationToken);
            if (comment is null)
            {
                return null;
            }

            var parents = new List<Comment>();
            var visited = new HashSet<string> { commentId };
            var parentId = comment.ParentCommentId;
            while (!string.IsNullOrEmpty(parentId) && parents.Count < MaxCommentDepth && visited.Add(parentId))
            {
                var parent = await mongoDao.GetCommentAsync(parentId, cancellationToken);
                if (parent is null)
                {
                    break;
                }

                parents.Add(parent);
                parentId = parent.ParentCommentId;
            }

            parents.Reverse();
            return parents;
        }

        /// <summary>
        /// Every reply below a comment (the answer chain) at any depth, ordered by time, at most
        /// <paramref name="limit"/>. Null when the comment does not exist.
        /// </summary>
        public static async Task<List<Comment>> GetCommentRepliesAsync(this IMongoDao mongoDao, string commentId,
            int limit, CancellationToken cancellationToken = default)
        {
            var comment = await mongoDao.GetCommentAsync(commentId, cancellationToken);
            if (comment is null)
            {
                return null;
            }

            var replies = new List<Comment>();
            var threadId = comment.ThreadBody?.ThreadId;
            if (string.IsNullOrEmpty(threadId))
            {
                return replies;
            }

            var visited = new HashSet<string> { commentId };
            var frontier = new List<string> { commentId };
            for (var depth = 0; depth < MaxCommentDepth && frontier.Count > 0 && replies.Count < limit; depth++)
            {
                var found = await mongoDao.GetRepliesToCommentsAsync(threadId, frontier, limit - replies.Count,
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
            return replies;
        }

        /// <summary>
        /// Comments from the same thread posted within ±<paramref name="window"/> of a comment, ordered by time.
        /// Null when the comment does not exist.
        /// </summary>
        public static async Task<List<Comment>> GetCommentThreadContextAsync(this IMongoDao mongoDao,
            string commentId, TimeSpan window, int limit, CancellationToken cancellationToken = default)
        {
            var comment = await mongoDao.GetCommentAsync(commentId, cancellationToken);
            if (comment is null)
            {
                return null;
            }

            var threadId = comment.ThreadBody?.ThreadId;
            if (string.IsNullOrEmpty(threadId))
            {
                return new List<Comment>();
            }

            var time = comment.CommentBody.Time;
            return await mongoDao.GetThreadCommentsInRangeAsync(threadId, time - window, time + window, limit,
                cancellationToken);
        }

        /// <summary>
        /// One page of a thread's chronology: <paramref name="limit"/> top-level comments after
        /// <paramref name="after"/> with their reply trees. Participants are only loaded for the first page.
        /// Null when the thread does not exist.
        /// </summary>
        public static async Task<CommentChronologyView> GetChronologyPageAsync(this IMongoDao mongoDao,
            string threadId, int limit, ChronologyCursor after, CancellationToken cancellationToken = default)
        {
            var thread = await mongoDao.GetThreadAsync(threadId, cancellationToken);
            if (thread == null)
            {
                return null;
            }

            // Fetch one extra root to learn whether another page exists without a separate count query.
            var rows = await mongoDao.GetChronologyRootsAsync(threadId, thread.Created, after, limit + 1,
                cancellationToken);
            var hasMore = rows.Count > limit;
            var page = rows.Take(limit).ToList();

            var participatedUsers = after == null
                ? await mongoDao.GetParticipatedUsersAsync(threadId, thread.Created, cancellationToken)
                : null;

            return new CommentChronologyView
            {
                Chronology = CommentChronology.BuildPage(page),
                Thread = thread,
                ParticipatedUsers = participatedUsers,
                NextCursor = hasMore ? ChronologyCursor.From(page[^1].CommentBody).Encode() : null
            };
        }

        /// <summary>Word frequencies of a user's comments posted in [<paramref name="fromUtc"/>, <paramref name="toUtc"/>).</summary>
        public static async Task<Dictionary<string, int>> GetUserWordCloudInRangeAsync(this IMongoDao mongoDao,
            string userId, DateTime fromUtc, DateTime toUtc, bool hungarianStem,
            CancellationToken cancellationToken = default)
        {
            using var cursor = await mongoDao.GetUserCommentMessagesInRangeCursorAsync(cancellationToken, userId,
                fromUtc, toUtc);
            return await WordCloudBuilder.CountAsync(cursor, hungarianStem, cancellationToken);
        }

        /// <summary>
        /// Sliding-window word cloud: the cloud of the trailing <paramref name="days"/> days (including today, UTC)
        /// plus one per-day diff for every step the window slides back, up to <paramref name="maxOffsetDays"/>.
        /// <c>delta = words(day entering the window) − words(day leaving it)</c>. One DB pass covers it all.
        /// The caller validates the arguments.
        /// </summary>
        public static async Task<SlidingWordCloud> GetUserSlidingWordCloudAsync(this IMongoDao mongoDao,
            string userId, int days, int maxOffsetDays, bool hungarianStem,
            CancellationToken cancellationToken = default)
        {
            // The window ends at the start of tomorrow (UTC) so today is included; day 0 is today.
            var endUtc = DateTime.UtcNow.Date.AddDays(1);
            var totalDays = days + maxOffsetDays;
            using var cursor = await mongoDao.GetUserCommentTimesAndMessagesInRangeCursorAsync(cancellationToken,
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
            var steps = new List<SlidingWordCloudStep>(maxOffsetDays);
            for (var k = 0; k < maxOffsetDays; k++)
            {
                steps.Add(new SlidingWordCloudStep(k + 1, WordCloudBuilder.Diff(perDay[k + days], perDay[k])));
            }

            return new SlidingWordCloud(endUtc, days, initial, steps);
        }

        /// <summary>
        /// The votes a user cast on comments posted in [from, to): the vote cursor reduced into statistics and the
        /// newest <paramref name="commentLimit"/> voted comment IDs. Shared by <c>GET /api/votes/user-votes</c> and
        /// the MCP tool <c>get_user_votes</c>.
        /// </summary>
        public static async Task<UserVotesCast> GetUserVotesCastAsync(this IMongoDao mongoDao, string userId,
            DateTimeOffset from, DateTimeOffset to, bool? upvotes, int commentLimit,
            CancellationToken cancellationToken = default)
        {
            var reducer = await mongoDao
                .GetVotesCastByUserCursorAsync(userId, from.UtcDateTime, to.UtcDateTime, upvotes, cancellationToken)
                .ReduceAsync(new CastVoteReducer(from, to, commentLimit),
                    (accumulator, vote) => accumulator.Add(vote), cancellationToken);
            return reducer.Build(userId, VoteFilterName(upvotes));
        }

        /// <summary>
        /// The votes a user's comments posted in [from, to) received: the cursor over the user's voted comments reduced
        /// into statistics and the newest <paramref name="commentLimit"/> voted comment IDs. Shared by
        /// <c>GET /api/votes/user-votes-received</c> and the MCP tool <c>get_user_votes_received</c>.
        /// </summary>
        public static async Task<UserVotesReceived> GetUserVotesReceivedAsync(this IMongoDao mongoDao, string userId,
            DateTimeOffset from, DateTimeOffset to, bool? upvotes, int commentLimit,
            CancellationToken cancellationToken = default)
        {
            var reducer = await mongoDao
                .GetVotesReceivedByUserCursorAsync(userId, from.UtcDateTime, to.UtcDateTime, upvotes, cancellationToken)
                .ReduceAsync(new ReceivedVoteReducer(from, to, commentLimit),
                    (accumulator, comment) => accumulator.Add(comment), cancellationToken);
            return reducer.Build(userId, VoteFilterName(upvotes));
        }

        /// <summary>
        /// The votes a user gave and received on comments posted in [from, to), side by side: the given and the
        /// received cursors are reduced at the same time, each into its own half of one
        /// <see cref="VoteBalanceReducer"/>. Shared by <c>GET /api/votes/user-vote-balance</c> and the MCP tool
        /// <c>get_user_vote_balance</c>.
        /// </summary>
        public static async Task<UserVoteBalance> GetUserVoteBalanceAsync(this IMongoDao mongoDao, string userId,
            DateTimeOffset from, DateTimeOffset to, bool? upvotes, CancellationToken cancellationToken = default)
        {
            var reducer = new VoteBalanceReducer(from, to);
            // The given scan (votes are not indexed) dominates; the received one is an index seek and runs alongside.
            await Task.WhenAll(
                mongoDao.GetVotesCastByUserCursorAsync(userId, from.UtcDateTime, to.UtcDateTime, upvotes,
                        cancellationToken)
                    .ReduceAsync(reducer.Given, (side, vote) => side.Add(vote), cancellationToken),
                mongoDao.GetVotesReceivedByUserCursorAsync(userId, from.UtcDateTime, to.UtcDateTime, upvotes,
                        cancellationToken)
                    .ReduceAsync(reducer.Received, (side, comment) => side.Add(comment), cancellationToken));
            return reducer.Build(userId, VoteFilterName(upvotes));
        }

        /// <summary>Parses the vote filter: <c>all</c> (or empty) = null, <c>up</c> = true, <c>down</c> = false.</summary>
        public static bool TryParseVoteFilter(string vote, out bool? upvotes)
        {
            switch ((vote ?? "all").Trim().ToLowerInvariant())
            {
                case "all" or "":
                    upvotes = null;
                    return true;
                case "up":
                    upvotes = true;
                    return true;
                case "down":
                    upvotes = false;
                    return true;
                default:
                    upvotes = null;
                    return false;
            }
        }

        public static string VoteFilterName(bool? upvotes) => upvotes switch
        {
            true => "up",
            false => "down",
            null => "all"
        };

        /// <summary>
        /// Folds every document of a cursor into <paramref name="seed"/> batch by batch, then disposes the cursor. Only
        /// the current batch and the accumulator are held in memory.
        /// </summary>
        public static async Task<TAccumulate> ReduceAsync<T, TAccumulate>(this Task<IAsyncCursor<T>> cursorTask,
            TAccumulate seed, Func<TAccumulate, T, TAccumulate> reducer, CancellationToken cancellationToken = default)
        {
            using var cursor = await cursorTask;
            var accumulator = seed;
            while (await cursor.MoveNextAsync(cancellationToken))
            {
                accumulator = cursor.Current.Aggregate(accumulator, reducer);
            }

            return accumulator;
        }

        /// <summary>Reads at most <paramref name="max"/> documents from a cursor and disposes it.</summary>
        public static async Task<List<T>> TakeAsync<T>(this Task<IAsyncCursor<T>> cursorTask, int max,
            CancellationToken cancellationToken = default)
        {
            using var cursor = await cursorTask;
            var items = new List<T>();
            while (items.Count < max && await cursor.MoveNextAsync(cancellationToken))
            {
                items.AddRange(cursor.Current.Take(max - items.Count));
            }

            return items;
        }
    }
}
