using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using MongoDB.Bson;
using MongoDB.Driver;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Enums;

namespace SpectBackend.Interfaces
{
    public interface IMongoDao
    {
        Task<IEnumerable<Comment>> GetLatestRegoringsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            string forumId = null, int limit = 100,
            int offset = 0);

        Task<IAsyncCursor<Comment>> GetLatestRegoringsCursorAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan, string forumId = null, int limit = 100, int offset = 0);

        IAsyncCursor<Comment> GetAllCommentsMatchesAsync(ISet<string> keywords, bool containsAll = false);

        Task<IAsyncCursor<Comment>> SearchCommentsCursored(
            CancellationToken cancellationToken,
            CommentSearchTextContains contains,
            ISet<string> userIds,
            ISet<string> forumIds,
            List<string> texts,
            int limit = 100,
            ChronologyCursor before = null,
            int batchSize = 1,
            SpectBackend.Utils.CommentTextQuery textQuery = null
        );

        /// <summary>The same search as <see cref="SearchCommentsCursored"/>, over the regorings collection.</summary>
        Task<IAsyncCursor<Comment>> SearchRegoringsCursored(
            CancellationToken cancellationToken,
            CommentSearchTextContains contains,
            ISet<string> userIds,
            ISet<string> forumIds,
            List<string> texts,
            int limit = 100,
            ChronologyCursor before = null,
            int batchSize = 1,
            SpectBackend.Utils.CommentTextQuery textQuery = null
        );

        Task<List<Comment>> GetRegoringsByUserAsync(CancellationToken cancellationToken, string userId);
        Task<IAsyncCursor<Comment>> GetRegoringsByUserCursorAsync(CancellationToken cancellationToken, string userId);
        Task<IAsyncCursor<Comment>> GetLastCommentsForUserCursorAsync(CancellationToken cancellationToken,
            string userId, TimeSpan window, ChronologyCursor before = null);
        Task<IAsyncCursor<string>> GetLastCommentMessagesForUserCursorAsync(CancellationToken cancellationToken,
            string userId, TimeSpan window);
        Task<List<Comment>> GetRecentCommentsAsync(CancellationToken cancellationToken);
        Task<List<StatisticsEntry>> GetForumStatisticsAsync(CancellationToken cancellationToken, TimeSpan timeSpan);

        Task<List<FirebaseRegistration>> GetFirebaseRegistrationsAsync(CancellationToken cancellationToken);
        
        Task<List<Comment>> GetLastCommentsForUserAsync(string userId, CancellationToken cancellationToken = default);

        Task<List<Comment>> GetLastCommentsForUserAsync(CancellationToken cancellationToken, string userId,
            TimeSpan timeSpan);

        Task<List<Comment>> GetUserCommentsInHourAsync(CancellationToken cancellationToken, string userId,
            DateTime hourStartUtc);

        Task<List<Comment>> GetUserCommentsInRangeAsync(CancellationToken cancellationToken, string userId,
            DateTime fromUtc, DateTime toUtc, int limit);

        Task<long> CountUserCommentsInRangeAsync(CancellationToken cancellationToken, string userId,
            DateTime fromUtc, DateTime toUtc);

        Task<IAsyncCursor<string>> GetUserCommentMessagesInRangeCursorAsync(CancellationToken cancellationToken,
            string userId, DateTime fromUtc, DateTime toUtc);

        Task<IAsyncCursor<CommentTimeMessage>> GetUserCommentTimesAndMessagesInRangeCursorAsync(
            CancellationToken cancellationToken, string userId, DateTime fromUtc, DateTime toUtc);

        Task<FirebaseRegistration> GetFirebaseRegistrationAsync(CancellationToken cancellationToken, string regId);
        Task<FirebaseCheckResponse> TouchFirebaseRegistrationAsync(CancellationToken cancellationToken, string regId);

        Task<List<MediaWithComments>> GetSavedMediaAsync(CancellationToken cancellationToken, TimeSpan? timeSpan,
            ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, MediaCursor before = null);

        IAsyncEnumerable<MediaWithComments> GetSavedMediaStreamAsync(CancellationToken cancellationToken,
            TimeSpan? timeSpan, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, MediaCursor before = null);

        Task<List<MediaWithComments>> GetSavedMediaByUserIdAsync(CancellationToken cancellationToken, string userId,
            ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, MediaCursor before = null);

        IAsyncEnumerable<MediaWithComments> GetSavedMediaByUserIdStreamAsync(CancellationToken cancellationToken,
            string userId, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, MediaCursor before = null);

        Task<MediaWithComments> GetSavedMediaByIdAsync(string name, CancellationToken cancellationToken = default);
        Task RemoveSavedMediaAsync(string name, CancellationToken cancellationToken);
        Task UpsertFirebaseRegistrationAsync(CancellationToken cancellationToken, FirebaseRegistration registration);
        Task RemoveFirebaseRegistrationAsync(CancellationToken cancellationToken, string regId);
        Task SaveMatchedCommentAsync(CommentWithMatch commentWithMatch);
        Task SaveCommentAsync(Comment comment);
        Task SaveCommentToRegoringsAsync(Comment comment);
        Task SetCommentImagesAsync(string disqusId, IEnumerable<MediaWithComments> images);
        Task PushForumStatAsync(StatisticsEntry statisticsEntry);
        Task<MediaWithComments> AddSavedMediaAsync(CancellationToken cancellationToken, MediaWithComments mediaWithComments,
            Comment comment);

        Task<List<WatchedForum>> GetAllWatchedForumsAsync(CancellationToken cancellationToken = default);
        Task<List<WatchedForum>> GetActiveWatchedForumsAsync(CancellationToken cancellationToken = default);
        Task<WatchedForum> GetWatchedForumAsync(string disqusId, CancellationToken cancellationToken = default);
        Task UpsertWatchedForumAsync(WatchedForum watchedForum);
        Task DeleteWatchedForumAsync(string disqusId);
        Task ActivateWatchedForumAsync(string disqusId);
        Task DeactivateWatchedForumAsync(string disqusId);
        /// <summary>Sets <c>aiPipeline.{step}</c> of the forum; <paramref name="step"/> must be in
        /// <see cref="AiPipelineFlags.Steps"/>.</summary>
        Task SetWatchedForumAiPipelineStepAsync(string disqusId, string step, bool enabled);
        Task<List<SavedSearch>> GetSavedSearchesAsync(int limit, CancellationToken cancellationToken = default);
        Task<long> CountSavedSearchesAsync(CancellationToken cancellationToken = default);
        Task<SavedSearch> GetSavedSearchByQueryHashAsync(string queryHash, CancellationToken cancellationToken = default);
        Task<bool> TryInsertSavedSearchAsync(SavedSearch savedSearch, CancellationToken cancellationToken = default);
        Task DeleteSavedSearchAsync(ObjectId id, CancellationToken cancellationToken = default);
        Task<bool> RecordSavedSearchUseAsync(ObjectId id, DateTime usedAt, CancellationToken cancellationToken = default);

        Task<List<ContainerServiceMetrics>> GetContainerMetricsAsync(DateTime from, DateTime to, int resolutionSeconds,
            string serviceName, CancellationToken cancellationToken = default);

        Task<List<Comment>> GetUserCommentsForHourAsync(CancellationToken cancellationToken, ISet<string> userIds,
            DateTime dateTime,
            string forumId = null);

        Task<List<Comment>> GetUserCommentsForHourFromAllCommentsAsync(CancellationToken cancellationToken,
            ISet<string> userIds,
            DateTime dateTime,
            string forumId = null);

        Task<FullUserData> FindUserAsync(string userId, CancellationToken cancellationToken = default);
        Task<IEnumerable<FullUserData>> GetUsersUnderLabelAsync(string label,
            CancellationToken cancellationToken = default);
        Task<IEnumerable<UserForumAcivity>> BulkFetchUserForumActivitiesAsync(ISet<string> userIds,
            CancellationToken cancellationToken = default);
        Task<List<Comment>> QueryAllCommentsAsync(CancellationToken cancellationToken, TimeSpan timeSpan);
        Task<UserData> GetUserAsync(string userId, CancellationToken cancellationToken = default);
        Task SaveThreadAsync(SavedThread savedThread);
        Task UpdateThreadLastPushAsync(string threadId, DateTime dateTime);
        Task IncrementThreadStatsAsync(string threadId, DateTime time, int comments, int votes);
        Task<SavedThread> GetThreadAsync(string threadId, CancellationToken cancellationToken = default);

        /// <summary>
        /// The comments of a thread with at least one geocoded place, newest first. With <paramref name="minZoom"/>
        /// only the places at least that precise are kept (see <see cref="GetLocatedCommentsAsync"/>).
        /// </summary>
        Task<List<Comment>> GetThreadLocatedCommentsAsync(string threadId, int? minZoom = null,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// The comments posted since <paramref name="from"/> with at least one geocoded place, newest first, at most
        /// <paramref name="limit"/>. An empty <paramref name="forumIds"/> means every forum. With
        /// <paramref name="minZoom"/> (1-18) a comment is returned only with a place at least that precise: geocoded,
        /// not approximate and with a zoom of at least <paramref name="minZoom"/>; its other places are left out of
        /// <c>geo.places</c>, and the limit counts only such comments. Null or 0: every geocoded place.
        /// </summary>
        Task<List<Comment>> GetLocatedCommentsAsync(IReadOnlyCollection<string> forumIds, DateTime from, int limit,
            int? minZoom = null, CancellationToken cancellationToken = default);

        /// <summary>
        /// The user's newest comments with at least one geocoded place, at most <paramref name="limit"/>. With
        /// <paramref name="minZoom"/> only the places at least that precise (see <see cref="GetLocatedCommentsAsync"/>).
        /// </summary>
        Task<List<Comment>> GetUserLocatedCommentsAsync(string userId, int limit, int? minZoom = null,
            CancellationToken cancellationToken = default);

        /// <summary>A thread's comments with only their author, time, ID and parent.</summary>
        Task<List<Comment>> GetThreadCommentActivityAsync(string threadId,
            CancellationToken cancellationToken = default);

        /// <summary>The current timed votes on a thread's comments.</summary>
        Task<List<TimestampedVote>> GetThreadVotesAsync(string threadId,
            CancellationToken cancellationToken = default);

        Task<List<SavedThread>> SearchThreadAsync(string searchString, int limit = 100,
            CancellationToken cancellationToken = default);
        Task<IAsyncCursor<SavedThread>> SearchThreadCursorAsync(string searchString, int limit = 100,
            CancellationToken cancellationToken = default);
        Task<List<Comment>> GetCommentsForThreadAsync(string threadId, DateTime from,
            CancellationToken cancellationToken = default);
        Task<List<CommentChronologyRow>> GetChronologyRootsAsync(string threadId, DateTime from,
            ChronologyCursor after, int limit, CancellationToken cancellationToken = default);
        Task<Dictionary<string, int>> GetParticipatedUsersAsync(string threadId, DateTime from,
            CancellationToken cancellationToken = default);
        Task<Comment> GetCommentAsync(string commentId, CancellationToken cancellationToken = default);

        /// <summary>The comments with these Disqus IDs, in no particular order; unknown IDs are skipped.</summary>
        Task<List<Comment>> GetCommentsByIdsAsync(IReadOnlyCollection<string> commentIds,
            CancellationToken cancellationToken = default);
        Task<List<Comment>> GetRepliesToCommentsAsync(string threadId, IReadOnlyCollection<string> parentCommentIds,
            int limit, CancellationToken cancellationToken = default);
        /// <summary>The comments of one forum posted at or after <paramref name="fromUtc"/>, newest first (comment.time descending), at most <paramref name="limit"/> (0: all of them).</summary>
        Task<List<Comment>> GetForumCommentsSinceAsync(string forumId, DateTime fromUtc, int limit,
            CancellationToken cancellationToken = default);

        /// <summary>The newest comments of one thread (replies included), newest first.</summary>
        Task<List<Comment>> GetLastThreadCommentsAsync(string threadId, int limit,
            CancellationToken cancellationToken = default);
        Task<List<Comment>> GetThreadCommentsInRangeAsync(string threadId, DateTime fromUtc, DateTime toUtc,
            int limit, CancellationToken cancellationToken = default);

        Task<List<SavedThread>> GetLastThreadsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            int limit = 100);
        Task<List<SavedThread>> GetLastThreadsFilteredAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            string search,
            int limit = 100 );

        Task<List<SavedThread>> GetLastThreadsTodayAsync(CancellationToken cancellationToken, int limit);
        Task<List<SavedThread>> GetLastThreadsTodayFilteredAsync(CancellationToken cancellationToken, string search, int limit);

        /// <summary>The newest threads of one forum, by creation time descending, optionally before a creation time.</summary>
        Task<List<SavedThread>> GetLastThreadsOfForumAsync(string forumId, int limit, DateTime? before,
            CancellationToken cancellationToken = default);
        Task AppendVoteAsync(DisqusVote vote);
        Task<List<Comment>> GetMostUpvotedCommentsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            int limit = 100);

        Task<List<TrollInformation>> GetTopTrollsAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan);

        Task<UserVoteSummary> GetUserVoteSummaryAsync(CancellationToken cancellationToken, string userId,
            TimeSpan timeSpan);

        /// <summary>
        /// A cursor over the votes <paramref name="userId"/> cast on comments posted in [from, to), newest comment
        /// first, projected to <see cref="CastVote"/>. <paramref name="upvotes"/>: true = only upvotes, false = only
        /// downvotes, null = both.
        /// </summary>
        Task<IAsyncCursor<CastVote>> GetVotesCastByUserCursorAsync(string userId, DateTime fromUtc, DateTime toUtc,
            bool? upvotes, CancellationToken cancellationToken = default);

        /// <summary>
        /// A cursor over the comments <paramref name="userId"/> posted in [from, to) that received votes, newest first,
        /// projected to <see cref="ReceivedVoteComment"/> with the voter IDs. <paramref name="upvotes"/>: true = only
        /// upvotes, false = only downvotes, null = both (the excluded direction comes back empty).
        /// </summary>
        Task<IAsyncCursor<ReceivedVoteComment>> GetVotesReceivedByUserCursorAsync(string userId, DateTime fromUtc,
            DateTime toUtc, bool? upvotes, CancellationToken cancellationToken = default);

        Task<ForumEngagementRelations> GetForumEngagementRelationsAsync(CancellationToken cancellationToken,
            string forumId, TimeSpan timeSpan);

        Task<VoteTimeline> GetVoteTimelineAsync(CancellationToken cancellationToken, string forumId,
            TimeSpan timeSpan);

        Task<List<DisqusCredential>> GetAllRobotsAsync(CancellationToken cancellationToken);
        Task<List<QuestionAndAnswer>> GetCommentsForAnAnsweringUsersAsync(
            CancellationToken cancellationToken, string answerUserId, int limit = 1000);

        Task<List<UserBackfillRun>> GetOutdatedUsersSnapshotsAsync(CancellationToken cancellationToken,
            string status, string jobId, int limit, int offset);
        Task<UserBackfillRun> GetOutdatedUsersSnapshotAsync(CancellationToken cancellationToken,
            string snapshotId);
    }
}