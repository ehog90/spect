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
    public interface IMongoDAO
    {
        [Obsolete]
        IEnumerable<WatchedEntity> GetWatchedEntities(EntityType entityType);

        [Obsolete]
        IEnumerable<WatchedEntity> GetExistingWatchedUsers();

        void SetUserMeta(string userId, EntityStatus entityStatus, DisqusUser userData);


        IEnumerable<UserWatchInfo> GetBulkUserWatchInfo(IEnumerable<string> userIds);

        [Obsolete]
        WatchedEntity GetWatchedEntity(EntityType entityType, string entityId);

        IEnumerable<Comment> GetLatestRegorings(TimeSpan timeSpan, string forumId = null, int limit = 100,
            int offset = 0);

        Comment GetCommentsByThreadId(string threadId);
        IEnumerable<Comment> GetCommentsFromWatchedUserCursor(string userId, int limit = 100, int offset = 0);
        IAsyncCursor<CommentWithMatch> GetAllCommentsFromWatchedUser(string userId);
        IAsyncCursor<Comment> GetAllCommentsMatches(IEnumerable<string> keywords, bool containsAll = false);

        Task<IEnumerable<Comment>> SearchCommentsIn(CommentsDataSource dataSource, SearchCriteria searchCriteria,
            int limit = 100,
            int offset = 0);

        IEnumerable<Comment> GetRegoringsByUser(string userId);
        IEnumerable<Comment> GetOwnComments();
        Task<IEnumerable<UserInfo>> GetUserData();
        Task<IEnumerable<UserInfo>> GetUserData24Hr();
        IEnumerable<CommentWithPastes> GetPastes(int limit = 100);

        WatchRuleAndStat GetForumStatistics(TimeSpan timeSpan, StatisticsType statisticsType = StatisticsType.OVERALL,
            string slug = "");

        IEnumerable<WatchRule> GetWatchRules();
        IEnumerable<FirebaseRegistration> GetFirebaseRegistrations();
        IEnumerable<Comment> GetCommentsForWatchRule(string slug, TimeSpan timeSpan, int limit);
        IEnumerable<Comment> GetAllCommentsFromLastDay();
        IEnumerable<Comment> GetAllCommentsFromLastDay(TimeSpan timeSpan);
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
        void AddBlockedUser(string userId);
        void RemoveBlockedUser(string userId);

        [Obsolete]
        BlockedUser GetBlockedUser(string userId);

        [Obsolete]
        IEnumerable<BlockedUser> GetAllBlockedUsers();

        [Obsolete]
        IEnumerable<BlockedUser> GetBlockedUsers(IEnumerable<string> userIds);

        IEnumerable<RecentActiveEntry> GetRecentActiveUsers();
        AssociatedProfile GetAssociatedProfilesFor(string userId);

        [Obsolete]
        string[] GetAllProfilesFor(string userId);

        void AddAssociatedProfileFor(string targetUserId, string userId);
        void RemoveAssociatedProfileFor(string targetUserId, string userId);
        IEnumerable<WatchedForum> GetAllWatchedForums();
        WatchedForum GetWatchedForum(string disqusId);
        void AddOrModifyWatchedForum(WatchedForum watchedForum);
        void DeleteWatchedForum(string disqusId);
        IEnumerable<Comment> GetUserCommentsForHour(string userId, DateTime dateTime, string forumId = null);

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
        Task<IEnumerable<UserMongo>> GetWatchedUsers();
        Task<IEnumerable<string>> GetWatchedUserIdsIncludeLabelled();
        Task<IEnumerable<UserMongo>> GetBlockedUsers();
        Task<IEnumerable<UserMongo>> GetAssociatedUsers(string userId);
        Task<IEnumerable<UserMongo>> BulkFindUsers(IEnumerable<string> userIds);
        UserMongo FindUser(string userId);
    }
}