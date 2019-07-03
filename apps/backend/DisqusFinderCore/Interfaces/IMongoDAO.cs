using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Enums;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using MongoDB.Driver;

namespace DisqusFinderCore.Interfaces
{
    public interface IMongoDao
    {
        IEnumerable<Comment> GetLatestRegorings(TimeSpan timeSpan, string forumId = null, int limit = 100,
            int offset = 0);

        Comment GetCommentsByThreadId(string threadId);
        Task<IEnumerable<Comment>> GetCommentsFromWatchedUserCursor(string userId, int limit = 100, int offset = 0);
        Task<IAsyncCursor<CommentWithMatch>> GetAllCommentsFromWatchedUser(string userId);
        Task<IAsyncCursor<Comment>> GetAllCommentsFromWatchedUserAll(string userId);
        IAsyncCursor<Comment> GetAllCommentsMatches(IEnumerable<string> keywords, bool containsAll = false);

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
            DateTime? from = null,
            DateTime? to = null,
            int limit = 100,
            int offset = 0,
            int batchSize = 0
            );

        IEnumerable<Comment> GetRegoringsByUser(string userId);
        IEnumerable<Comment> GetOwnComments();
        Task<IEnumerable<CommentWithPastes>> GetPastes(int limit = 100);

        WatchRuleAndStat GetForumStatistics(TimeSpan timeSpan, StatisticsType statisticsType = StatisticsType.OVERALL,
            string slug = "");

        IEnumerable<WatchRule> GetWatchRules();
        IEnumerable<FirebaseRegistration> GetFirebaseRegistrations();
        IEnumerable<Comment> GetCommentsForWatchRule(string slug, TimeSpan timeSpan, int limit);
        IEnumerable<Comment> GetAllComments();
        IEnumerable<Comment> GetAllComments(TimeSpan timeSpan);
        Task<IAsyncCursor<Comment>> GetAllCommentsCursored(TimeSpan timeSpan);
        FirebaseRegistration GetFirebaseRegistration(string regId);
        FirebaseCheckResponse TouchFirebaseRegistration(string regId);
        Task<List<MediaWithComments>> GetSavedMedia(TimeSpan timeSpan, int limit = 0, int offset = 0);
        Task<IAsyncCursor<MediaWithComments>> GetSavedMediaCursored(TimeSpan timeSpan, int limit = 0, int offset = 0);
        Task<List<MediaWithComments>> GetSavedMediaByUserId(string userId, int limit = 0, int offset = 0);
        Task<IAsyncCursor<MediaWithComments>> GetSavedMediaByUserIdCursored(string userId, int limit = 0, int offset = 0);
        Task<MediaWithComments> GetSavedMediaById(string name);

        void UpsertFirebaseRegistration(FirebaseRegistration registration);
        void RemoveFirebaseRegistration(string regId);
        void AddOrReplaceWatchRule(WatchRule watchRule);
        void RemoveWatchRule(string slug);
        void SaveMatchedComment(CommentWithMatch commentWithMatch);
        void SaveComment(Comment comment);
        void SaveCommentToRegorings(Comment comment);
        void SaveCommentWithSimilarity(CommentWithPaste commentWithPaste);
        void PushForumStat(StatisticsEntry statisticsEntry);
        void EnrichStatsWithEmtyEntries();
        void AddSavedMedia(MediaWithComments mediaWithComments, Comment comment);

        IEnumerable<RecentActiveEntry> GetRecentActiveUsers();
        IEnumerable<WatchedForum> GetAllWatchedForums();
        WatchedForum GetWatchedForum(string disqusId);
        void AddOrModifyWatchedForum(WatchedForum watchedForum);
        void DeleteWatchedForum(string disqusId);

        [Obsolete]
        Task<IEnumerable<Comment>> GetUserCommentsForHour(IEnumerable<string> userIds, DateTime dateTime,
            string forumId = null);

        Task<IEnumerable<Comment>> GetUserCommentsForHourFromAllComments(IEnumerable<string> userIds, DateTime dateTime,
            string forumId = null);

        Task<List<FullExtendedUserData>> GetOutdatedUsers();
        Task<bool> IsUserSaved(string userId);
        Task UpdateUserStatistics(Comment comment);
        Task UpsertUser(string userId, DisqusUser disqusUser, EntityStatus status);
        Task<FullExtendedUserData> WatchUser(string userId);
        Task<FullExtendedUserData> UnwatchUser(string userId);
        Task<FullExtendedUserData> BlockUser(string userId);
        Task<FullExtendedUserData> UnblockUser(string userId);
        Task<FullExtendedUserData> AddLabelToUser(string userId, string label);
        Task<FullExtendedUserData> AddCustomNameToUser(string userId, string customName);
        Task<FullExtendedUserData> RemoveLabelFromUser(string userId);
        Task<FullExtendedUserData> RemoveCustomNameFromUser(string userId);
        List<ExtendedUserData> GetWatchedUsers();
        Task<IAsyncCursor<ExtendedUserData>> GetAllUsers();
        Task<SortedSet<string>> GetWatchedUserIdsIncludeLabelledAsync();
        SortedSet<string> GetWatchedUserIdsIncludeLabelled();
        Task<IEnumerable<ExtendedUserData>> BulkFindUsers(IEnumerable<string> userIds);
        Task<IAsyncCursor<ExtendedUserData>> BulkFindUsersCursored(IEnumerable<string> userIds);
        Task<List<ExtendedUserData>> SearchUsers(string keywords, bool ignoreHistoricNames = false, int limit = 100);
        FullExtendedUserData FindUser(string userId);
        Task<IEnumerable<FullExtendedUserData>> GetUsersUnderLabel(string label);
        Task<IEnumerable<UserForumAcivity>> BulkFetchUserForumActivities(IEnumerable<string> userIds);
        Task<List<Comment>> QueryAllComments(TimeSpan timeSpan);
        Task<ExtendedUserData> GetUser(string userId);
        
        Task MigrateMedia();
    }
}