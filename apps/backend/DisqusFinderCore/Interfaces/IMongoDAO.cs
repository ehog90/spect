using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Enums;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Enums;
using MongoDB.Driver;

namespace DisqusFinderCore.Interfaces
{
    public interface IMongoDao
    {
        Task<IEnumerable<Comment>> GetLatestRegoringsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            string forumId = null, int limit = 100,
            int offset = 0);

        IAsyncCursor<Comment> GetAllCommentsMatchesAsync(ISet<string> keywords, bool containsAll = false);


        Task<IAsyncCursor<Comment>> SearchCommentsCursored(
            CancellationToken cancellationToken,
            CommentsDataSource commentsDataSource,
            CommentSearchTextContains contains,
            ISet<string> userIds,
            ISet<string> forumIds,
            List<string> texts,
            int limit = 100,
            int offset = 0,
            int batchSize = 1
        );

        Task<List<Comment>> GetRegoringsByUserAsync(CancellationToken cancellationToken, string userId);

        Task<List<Comment>> GetOwnCommentsAsync(CancellationToken cancellationToken);

        List<Comment> GetOwnComments(CancellationToken cancellationToken);

        Task<List<Comment>> GetRecentCommentsAsync(CancellationToken cancellationToken);

        Task<IEnumerable<CommentWithPastes>> GetPastesAsync(CancellationToken cancellationToken, int limit = 100);

        Task<WatchRuleAndStat> GetForumStatisticsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            StatisticsType statisticsType = StatisticsType.OVERALL,
            string slug = "");

        Task<List<StatisticsEntry>> GetForumStatisticsAsyncV2(CancellationToken cancellationToken,
            TimeSpan timeSpan, string slug = "");

        Task<List<WatchRule>> GetWatchRulesAsync(CancellationToken cancellationToken);

        Task<List<FirebaseRegistration>> GetFirebaseRegistrationsAsync(CancellationToken cancellationToken);

        Task<List<CommentWithMatch>> GetCommentsForWatchRuleAsync(CancellationToken cancellationToken, string slug,
            TimeSpan timeSpan, int limit);

        Task<List<Comment>> GetLastCommentsForUserAsync(string userId);

        Task<List<Comment>> GetLastCommentsForUserAsync(CancellationToken cancellationToken, string userId,
            TimeSpan timeSpan);

        Task<IAsyncCursor<Comment>> GetAllCommentsCursoredAsync(CancellationToken cancellationToken, TimeSpan timeSpan);

        Task<FirebaseRegistration> GetFirebaseRegistrationAsync(CancellationToken cancellationToken, string regId);

        Task<FirebaseCheckResponse> TouchFirebaseRegistrationAsync(CancellationToken cancellationToken, string regId);

        Task<List<MediaWithComments>> GetSavedMediaAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, int offset = 0);

        Task<List<MediaWithComments>> GetSavedMediaByUserIdAsync(CancellationToken cancellationToken, string userId,
            ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, int offset = 0);


        Task<MediaWithComments> GetSavedMediaByIdAsync(string name);

        Task RemoveSavedMediaAsync(string name, CancellationToken cancellationToken);

        Task UpsertFirebaseRegistrationAsync(CancellationToken cancellationToken, FirebaseRegistration registration);

        Task RemoveFirebaseRegistrationAsync(CancellationToken cancellationToken, string regId);

        Task AddOrReplaceWatchRuleAsync(CancellationToken cancellationToken, WatchRule watchRule);

        Task RemoveWatchRuleAsync(CancellationToken cancellationToken, string slug);

        Task SaveMatchedCommentAsync(CommentWithMatch commentWithMatch);

        Task SaveCommentAsync(Comment comment);

        Task SaveCommentToRegoringsAsync(Comment comment);

        Task SaveCommentWithSimilarityAsync(CommentWithPaste commentWithPaste);

        Task PushForumStatAsync(StatisticsEntry statisticsEntry);

        Task EnrichStatsWithEmptyEntriesAsync(CancellationToken cancellationToken);

        Task AddSavedMediaAsync(CancellationToken cancellationToken, MediaWithComments mediaWithComments,
            Comment comment);

        Task<List<WatchedForum>> GetAllWatchedForumsAsync();

        Task<List<WatchedForum>> GetActiveWatchedForumsAsync();

        Task<WatchedForum> GetWatchedForumAsync(string disqusId);

        Task AddOrModifyWatchedForumAsync(WatchedForum watchedForum);

        Task DeleteWatchedForumAsync(string disqusId);

        Task ActivateWatchedForumAsync(string disqusId);

        Task DeactivateWatchedForumAsync(string disqusId);

        Task<List<Comment>> GetUserCommentsForHourAsync(CancellationToken cancellationToken, ISet<string> userIds,
            DateTime dateTime,
            string forumId = null);

        Task<List<Comment>> GetUserCommentsForHourFromAllCommentsAsync(CancellationToken cancellationToken,
            ISet<string> userIds,
            DateTime dateTime,
            string forumId = null);

        Task<List<FullExtendedUserData>> GetOutdatedUsersAsync();

        Task<IAsyncCursor<FullExtendedUserData>> GetOutdatedUsersCursoredAsync();

        Task<bool> IsUserSavedAsync(string userId);
        Task UpdateUserStatisticsAsync(Comment comment);
        Task UpsertUserAsync(string userId, DisqusUser disqusUser, EntityStatus status);
        Task<FullExtendedUserData> BlockUserAsync(string userId);
        Task<FullExtendedUserData> UnblockUserAsync(string userId);
        Task<FullExtendedUserData> AddLabelToUserAsync(string userId, string label);
        Task<FullExtendedUserData> AddCustomNameToUserAsync(string userId, string customName);
        Task<FullExtendedUserData> RemoveLabelFromUserAsync(string userId);
        Task<FullExtendedUserData> RemoveCustomNameFromUserAsync(string userId);


        Task<IEnumerable<ExtendedUserData>> BulkFindUsersAsync(ISet<string> userIds);
        Task<IAsyncCursor<ExtendedUserData>> BulkFindUsersCursoredAsync(ISet<string> userIds);

        Task<ExtendedUserData> FindUserAsync(string userId);

        Task<List<ExtendedUserData>> SearchUsersAsync(string keywords, CancellationToken cancellationToken,
            bool ignoreHistoricNames = false,
            int limit = 100);

        [Obsolete]
        FullExtendedUserData FindUser(string userId);

        Task<IAsyncCursor<FullExtendedUserData>> GetAllUsersCursoredAsync(CancellationToken cancellationToken);

        Task<IEnumerable<FullExtendedUserData>> GetUsersUnderLabelAsync(string label);
        Task<IEnumerable<UserForumAcivity>> BulkFetchUserForumActivitiesAsync(ISet<string> userIds);
        Task<List<Comment>> QueryAllCommentsAsync(CancellationToken cancellationToken, TimeSpan timeSpan);
        Task<ExtendedUserData> GetUserAsync(string userId);
        Task MigrateMediaAsync();

        Task SaveThreadAsync(SavedThread savedThread);

        Task UpdateThreadLastPushAsync(string threadId, DateTime dateTime);

        Task<SavedThread> GetThreadAsync(string threadId);

        Task<List<SavedThread>> SearchThreadAsync(string searchString, int limit = 100);

        Task<List<Comment>> GetCommentsForThreadAsync(string threadId, DateTime from);

        Task<Comment> GetCommentAsync(string commentId);

        Task<List<SavedThread>> GetLastThreadsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            int limit = 100);

        Task<List<SavedThread>> GetLastThreadsTodayAsync(CancellationToken cancellationToken, int limit);

        Task<List<SavedThread>> GetLastActiveThreadsAsync(TimeSpan timeSpan);

        Task AppendVoteAsync(DisqusVote vote);

        Task<SpectPreference> GetPreferenceAsync(SpectPreference.PreferenceType preferenceType);

        SpectPreference GetPreference(SpectPreference.PreferenceType preferenceType);
        Task SavePreferenceAsync(SpectPreference.PreferenceType preferenceType, string value);
        Task<List<SpectPreference>> GetAllPreferencesAsync();

        Task<List<Comment>> GetMostUpvotedCommentsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            int limit = 100);

        Task<List<TrollInformation>> GetTopTrollsAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan);

        Task EnrichCommentWithMedia(CancellationToken cancellationToken,
            Comment comment);

        Task<List<DisqusCredential>> GetAllRobotsAsync(CancellationToken cancellationToken);
        Task AddRobotAsync(CancellationToken cancellationToken, DisqusCredential credential);
        Task RemoveRobotAsync(CancellationToken cancellationToken, string apiKey);
        Task<FullExtendedUserData> FlagbotUserAsync(CancellationToken cancellationToken, string userId);
        Task<FullExtendedUserData> UnflagbotUserAsync(CancellationToken cancellationToken, string userId);
        Task<List<FullExtendedUserData>> GetFlagbottedUsersAsync(CancellationToken cancellationToken);

        Task<List<QuestionAndAnswer>> GetCommentsForAnAnsweringUsersAsync(
            CancellationToken cancellationToken, string answerUserId, int limit = 1000);

        Task AppendLifeIndexToUser(CancellationToken cancellationToken, string userId, double lifeIndex);
    }
}