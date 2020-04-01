using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Enums;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using MongoDB.Driver;

namespace DisqusFinderCore.Interfaces
{
    public interface IMongoDao
    {
        Task<IEnumerable<Comment>> GetLatestRegoringsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            string forumId = null, int limit = 100,
            int offset = 0);

        Task<IEnumerable<Comment>>
            GetCommentsFromWatchedUserCursorAsync(string userId, int limit = 100, int offset = 0);

        Task<IAsyncCursor<CommentWithMatch>> GetAllCommentsFromWatchedUserAsync(string userId);
        Task<IAsyncCursor<Comment>> GetAllCommentsFromWatchedUserAllAsync(string userId, TimeSpan timeSpan, int limit);
        IAsyncCursor<Comment> GetAllCommentsMatchesAsync(IEnumerable<string> keywords, bool containsAll = false);

        Task<IEnumerable<Comment>> SearchCommentsIn(
            CommentsDataSource dataSource,
            SearchCriteria searchCriteria,
            DateTime? from = null,
            DateTime? to = null,
            int limit = 100,
            int offset = 0);

        Task<IAsyncCursor<Comment>> SearchCommentsInCursored(
            CommentsDataSource dataSource,
            SearchCriteria searchCriteria,
            List<string> userIds,
            DateTime? from = null,
            DateTime? to = null,
            int limit = 100,
            int offset = 0,
            int batchSize = 0
        );

        Task<IAsyncCursor<Comment>> SearchCommentsCursored(
            CancellationToken cancellationToken,
            CommentsDataSource commentsDataSource,
            CommentSearchTextContains contains,
            List<string> userIds,
            List<string> texts,
            int limit = 100,
            int offset = 0,
            int batchSize = 0
        );
        
        Task<List<Comment>> GetRegoringsByUserAsync(CancellationToken cancellationToken, string userId);
        
        Task<List<Comment>> GetOwnCommentsAsync(CancellationToken cancellationToken);

        List<Comment> GetOwnComments(CancellationToken cancellationToken);

        Task<IEnumerable<CommentWithPastes>> GetPastesAsync(int limit = 100);

        Task<WatchRuleAndStat> GetForumStatisticsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            StatisticsType statisticsType = StatisticsType.OVERALL,
            string slug = "");

        Task<List<WatchRule>> GetWatchRulesAsync();

        [Obsolete]
        IEnumerable<FirebaseRegistration> GetFirebaseRegistrations();

        [Obsolete]
        IEnumerable<Comment> GetCommentsForWatchRule(string slug, TimeSpan timeSpan, int limit);

        Task<List<Comment>> GetLastCommentsForUserAsync(string userId);

        Task<IAsyncCursor<Comment>> GetLastCommentsForUserCursoredAsync(string userId);

        Task<IAsyncCursor<Comment>> GetAllCommentsCursoredAsync(TimeSpan timeSpan);

        [Obsolete]
        FirebaseRegistration GetFirebaseRegistration(string regId);

        [Obsolete]
        FirebaseCheckResponse TouchFirebaseRegistration(string regId);

        Task<List<MediaWithComments>> GetSavedMediaAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            int limit = 0, int offset = 0);

        Task<IAsyncCursor<MediaWithComments>> GetSavedMediaCursoredAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan, int limit = 0,
            int offset = 0);

        Task<List<MediaWithComments>> GetSavedMediaByUserIdAsync(CancellationToken cancellationToken, string userId,
            int limit = 0, int offset = 0);

        Task<IAsyncCursor<MediaWithComments>> GetSavedMediaByUserIdCursoredAsync(CancellationToken cancellationToken,
            string userId, int limit = 0,
            int offset = 0);

        Task<MediaWithComments> GetSavedMediaByIdAsync(string name);

        [Obsolete]
        void UpsertFirebaseRegistration(FirebaseRegistration registration);

        [Obsolete]
        void RemoveFirebaseRegistration(string regId);

        [Obsolete]
        void AddOrReplaceWatchRule(WatchRule watchRule);

        [Obsolete]
        void RemoveWatchRule(string slug);

        Task SaveMatchedCommentAsync(CommentWithMatch commentWithMatch);

        Task SaveCommentAsync(Comment comment);

        Task SaveCommentToRegoringsAsync(Comment comment);

        Task SaveCommentWithSimilarityAsync(CommentWithPaste commentWithPaste);

        Task PushForumStatAsync(StatisticsEntry statisticsEntry);

        Task EnrichStatsWithEmptyEntriesAsync();

        Task AddSavedMediaAsync(MediaWithComments mediaWithComments, Comment comment);

        [Obsolete]
        IEnumerable<RecentActiveEntry> GetRecentActiveUsers();

        Task<IEnumerable<WatchedForum>> GetAllWatchedForumsAsync();

        Task<List<WatchedForum>> GetActiveWatchedForumsAsync();

        Task<WatchedForum> GetWatchedForumAsync(string disqusId);

        Task AddOrModifyWatchedForumAsync(WatchedForum watchedForum);

        Task DeleteWatchedForumAsync(string disqusId);

        Task ActivateWatchedForumAsync(string disqusId);

        Task DeactivateWatchedForumAsync(string disqusId);

        [Obsolete]
        Task<IEnumerable<Comment>> GetUserCommentsForHourAsync(IEnumerable<string> userIds, DateTime dateTime,
            string forumId = null);

        Task<IEnumerable<Comment>> GetUserCommentsForHourFromAllCommentsAsync(IEnumerable<string> userIds,
            DateTime dateTime,
            string forumId = null);

        Task<List<FullExtendedUserData>> GetOutdatedUsersAsync();
        Task<bool> IsUserSavedAsync(string userId);
        Task UpdateUserStatisticsAsync(Comment comment);
        Task UpsertUserAsync(string userId, DisqusUser disqusUser, EntityStatus status);
        Task<FullExtendedUserData> WatchUserAsync(string userId);
        Task<FullExtendedUserData> UnwatchUserAsync(string userId);
        Task<FullExtendedUserData> BlockUserAsync(string userId);
        Task<FullExtendedUserData> UnblockUserAsync(string userId);
        Task<FullExtendedUserData> AddLabelToUserAsync(string userId, string label);
        Task<FullExtendedUserData> AddCustomNameToUserAsync(string userId, string customName);
        Task<FullExtendedUserData> RemoveLabelFromUserAsync(string userId);
        Task<FullExtendedUserData> RemoveCustomNameFromUserAsync(string userId);

        [Obsolete]
        List<ExtendedUserData> GetWatchedUsers();

        Task<IAsyncCursor<ExtendedUserData>> GetAllUsersAsync();
        Task<SortedSet<string>> GetWatchedUserIdsIncludeLabelledAsync();


        Task<IEnumerable<ExtendedUserData>> BulkFindUsersAsync(IEnumerable<string> userIds);
        Task<IAsyncCursor<ExtendedUserData>> BulkFindUsersCursoredAsync(IEnumerable<string> userIds);

        Task<List<ExtendedUserData>> SearchUsersAsync(string keywords, bool ignoreHistoricNames = false,
            int limit = 100);

        [Obsolete]
        FullExtendedUserData FindUser(string userId);

        Task<IEnumerable<FullExtendedUserData>> GetUsersUnderLabelAsync(string label);
        Task<IEnumerable<UserForumAcivity>> BulkFetchUserForumActivitiesAsync(IEnumerable<string> userIds);
        Task<List<Comment>> QueryAllCommentsAsync(TimeSpan timeSpan);
        Task<ExtendedUserData> GetUserAsync(string userId);
        Task MigrateMediaAsync();

        Task SaveThreadAsync(SavedThread savedThread);

        Task UpdateThreadLastPushAsync(string threadId, DateTime dateTime);

        Task<SavedThread> GetThreadAsync(string threadId);

        Task<List<SavedThread>> SearchThreadAsync(string searchString, int limit = 100);

        Task<List<Comment>> GetCommentsForThreadAsync(string threadId, DateTime from);

        Task<Comment> GetCommentAsync(string commentId);

        Task<List<SavedThread>> GetLastThreadsAsync(TimeSpan timeSpan);

        Task<List<SavedThread>> GetLastActiveThreadsAsync(TimeSpan timeSpan);

        Task AppendVoteAsync(DisqusVote vote);

        Task<SavedVote> GetVoteStatisticsForCommentAsync(string commendDisqusId);

        Task<SpectPreference> GetPreferenceAsync(SpectPreference.PreferenceType preferenceType);

        SpectPreference GetPreference(SpectPreference.PreferenceType preferenceType);
        Task SavePreferenceAsync(SpectPreference.PreferenceType preferenceType, string value);
        Task<List<SpectPreference>> GetAllPreferencesAsync();
    }
}