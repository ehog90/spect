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
        IAsyncCursor<Comment> GetAllCommentsMatches(IEnumerable<string> keywords, bool containsAll = false);

        Task<IEnumerable<Comment>> SearchCommentsIn(
            CommentsDataSource dataSource,
            SearchCriteria searchCriteria,
            DateTime? from = null,
            DateTime? to = null,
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
        Task<List<Media>> GetSavedMediaByForums(TimeSpan timeSpan);
        Task<List<Media>> GetSavedMediaByUserId(string userId);
        Task<Media> GetSavedMediaById(string name);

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
        Task<UserMongo> AddCustomNameToUser(string userId, string customName);
        Task<UserMongo> RemoveLabelFromUser(string userId);
        Task<UserMongo> RemoveCustomNameFromUser(string userId);
        List<UserBase> GetWatchedUsers();
        Task<SortedSet<string>> GetWatchedUserIdsIncludeLabelledAsync();
        SortedSet<string> GetWatchedUserIdsIncludeLabelled();

        Task<IEnumerable<UserBase>> BulkFindUsers(IEnumerable<string> userIds);
        Task<List<UserBase>> SearchUsers(string keywords, bool ignoreHistoricNames = false, int limit = 100);
        UserMongo FindUser(string userId);
        Task<IEnumerable<UserMongo>> GetUsersUnderLabel(string label);

        Task PopulateKeywords();
        Task<IEnumerable<UserForumAcivity>> BulkFetchUserForumActivities(IEnumerable<string> userIds);
        Task<List<Comment>> QueryAllComments(TimeSpan timeSpan);
        Task<UserBase> GetUser(string userId);
    }
}