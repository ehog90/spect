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
        [Obsolete]
        IEnumerable<WatchedEntity> GetWatchedEntities(EntityType entityType);

        [Obsolete]
        IEnumerable<WatchedEntity> GetExistingWatchedUsers();

        [Obsolete]
        void SetUserMeta(string userId, EntityStatus entityStatus, DisqusUser userData);

        [Obsolete]
        IEnumerable<UserWatchInfo> GetBulkUserWatchInfo(IEnumerable<string> userIds);

        [Obsolete]
        WatchedEntity GetWatchedEntity(EntityType entityType, string entityId);

        IEnumerable<Comment> GetLatestRegorings(TimeSpan timeSpan, string forumId = null, int limit = 100,
            int offset = 0);

        Comment GetCommentsByThreadId(string threadId);
        Task<IEnumerable<Comment>> GetCommentsFromWatchedUserCursor(string userId, int limit = 100, int offset = 0);
        Task<IAsyncCursor<CommentWithMatch>> GetAllCommentsFromWatchedUser(string userId);
        IAsyncCursor<Comment> GetAllCommentsMatches(IEnumerable<string> keywords, bool containsAll = false);

        Task<IEnumerable<Comment>> SearchCommentsIn(CommentsDataSource dataSource, SearchCriteria searchCriteria,
            int limit = 100,
            int offset = 0);

        IEnumerable<Comment> GetRegoringsByUser(string userId);
        IEnumerable<Comment> GetOwnComments();
        IEnumerable<CommentWithPastes> GetPastes(int limit = 100);

        WatchRuleAndStat GetForumStatistics(TimeSpan timeSpan, StatisticsType statisticsType = StatisticsType.OVERALL,
            string slug = "");

        IEnumerable<WatchRule> GetWatchRules();
        IEnumerable<FirebaseRegistration> GetFirebaseRegistrations();
        IEnumerable<Comment> GetCommentsForWatchRule(string slug, TimeSpan timeSpan, int limit);
        IEnumerable<Comment> GetAllComments();
        IEnumerable<Comment> GetAllComments(TimeSpan timeSpan);
        FirebaseRegistration GetFirebaseRegistration(string regId);
        FirebaseCheckResponse TouchFirebaseRegistration(string regId);
        IEnumerable<SavedMediaByForum> GetSavedMediaByForums(TimeSpan timeSpan);
        IEnumerable<SavedMediaByForum> GetSavedMediaByUserId(string userId);

        void UpsertFirebaseRegistration(FirebaseRegistration registration);
        void RemoveFirebaseRegistration(string regId);
        void AddOrReplaceWatchRule(WatchRule watchRule);
        void RemoveWatchRule(string slug);

        [Obsolete]
        void AddNewEntity(WatchedEntity entity);

        void SaveMatchedComment(CommentWithMatch commentWithMatch);
        void SaveComment(Comment comment);
        void SaveCommentToRegorings(Comment comment);
        void DeleteEntity(string id);
        void SaveCommentWithSimilarity(CommentWithPaste commentWithPaste);
        void PushForumStat(StatisticsEntry statisticsEntry);
        void EnrichStatsWithEmtyEntries();
        void AddSavedMedia(Media media, Comment comment);

        IEnumerable<RecentActiveEntry> GetRecentActiveUsers();
        IEnumerable<WatchedForum> GetAllWatchedForums();
        WatchedForum GetWatchedForum(string disqusId);
        void AddOrModifyWatchedForum(WatchedForum watchedForum);
        void DeleteWatchedForum(string disqusId);
        Task<IEnumerable<Comment>> GetUserCommentsForHour(string userId, DateTime dateTime, string forumId = null);

        Task<List<UserMongo>> GetOutdatedUsers();
        Task<bool> IsUserSaved(string userId);
        Task UpdateUserStatistics(Comment comment);
        Task UpsertUser(string userId, DisqusUser disqusUser, EntityStatus status);
        Task<UserMongo> WatchUser(string userId);
        Task<UserMongo> UnwatchUser(string userId);
        Task<UserMongo> BlockUser(string userId);
        Task<UserMongo> UnblockUser(string userId);
        Task<UserMongo> AddLabelToUser(string userId, string label);
        Task<UserMongo> RemoveLabelFromUser(string userId);
        List<UserBase> GetWatchedUsers();
        Task<SortedSet<string>> GetWatchedUserIdsIncludeLabelledAsync();
        SortedSet<string> GetWatchedUserIdsIncludeLabelled();
        Task<IEnumerable<UserMongo>> GetBlockedUsers();
        Task<IEnumerable<UserMongo>> GetAllUsersRelatedTo(string userId);
        Task<IEnumerable<UserBase>> BulkFindUsers(IEnumerable<string> userIds);
        Task<List<UserBase>> SearchUsers(string keywords);
        UserMongo FindUser(string userId);
        Task<IEnumerable<UserMongo>> GetUsersUnderLabel(string label);

        Task AddCommentsToTemporaryCollection();
        Task<IAsyncCursor<Comment>> GetTemporaryAllCommentsCursor();
        Task EraseUsers();
        Task PopulateKeywords();
        Task<List<UserBase>> GetWatchedUsersAsync();
        Task PopulateHistoricBenchmarkFromTempUsers();
    }
}