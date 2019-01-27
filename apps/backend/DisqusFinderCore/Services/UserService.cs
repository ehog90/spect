using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class UserService : IUserService
    {
        private readonly IMongoDao _mongoDao;
        private readonly IConfigService _configService;
        private readonly IUserStatusService _userStatusService;
        public SortedSet<string> WatchedUsers { get; private set; }
        public List<BasicUserData> UsersCache { get; private set; }

        public UserService(
            IMongoDao mongoDao,
            IConfigService configService,
            IUserStatusService userStatusService
        )
        {
            _mongoDao = mongoDao;
            _configService = configService;
            _userStatusService = userStatusService;
            UpdateWatchedUsers();

            var timerOutdated = Observable.Interval(TimeSpan.FromHours(2)).StartWith(-1);
            timerOutdated.Subscribe(_ => CheckUsersStatus(false));
            var timerAll = Observable.Interval(TimeSpan.FromHours(6))
                .StartWith(-1).Delay(TimeSpan.FromMinutes(30));
            timerAll.Subscribe(_ => CheckUsersStatus(true));
            var timerForUsersCache = Observable.Interval(TimeSpan.FromHours(6)).StartWith(-1);
            timerForUsersCache.Subscribe(_ => UpdateUsersCache());
        }

        private async Task UpsertUser(string userId)
        {
            var userData = await _userStatusService.GetStatusForUser(userId);
            await _mongoDao.UpsertUser(userId, userData.Item2, userData.Item1);
        }

        public void UpdateWatchedUsers()
        {
            WatchedUsers = _mongoDao.GetWatchedUserIdsIncludeLabelled();
        }

        public async void UpdateWatchedUsersAsync()
        {
            WatchedUsers = await _mongoDao.GetWatchedUserIdsIncludeLabelledAsync();
        }

        public async Task PushNewComments(CommentsAndForum commentsAndForum)
        {
            var newCommentsByUser = commentsAndForum.Comments.GroupBy(x => x.CommentBody.Author.UserId).ToList();
            foreach (var commentsByUser in newCommentsByUser)
            {
                if (!await _mongoDao.IsUserSaved(commentsByUser.Key))
                {
                    await UpsertUser(commentsByUser.Key);
                }

                var commentsByTime = commentsByUser.OrderBy(x => x.CommentBody.Time);
                foreach (var comment in commentsByTime)
                {
                    await _mongoDao.UpdateUserStatistics(comment);
                }
            }
        }

        public async Task UpdateUsersCache()
        {
            var usersCursor = await _mongoDao.GetAllUsers();
            UsersCache = await usersCursor.GetCacheableData();
            Console.WriteLine($"[UserService] User cache updated");
        }

        public async Task CheckOutdatedUsers(bool includeAllOutdated = false)
        {
            var allWatchedUserIds = (await _mongoDao.GetWatchedUserIdsIncludeLabelledAsync()).ToHashSet();
            var outdatedUserIds = (await _mongoDao.GetOutdatedUsers()).Select(x => x.UserId).ToHashSet();
            var allNeedToCheck =
                includeAllOutdated ? allWatchedUserIds.CreateUnion(outdatedUserIds) : allWatchedUserIds;
            foreach (var watchedUserId in allNeedToCheck)
            {
                await UpsertUser(watchedUserId);
            }
        }


        private async void CheckUsersStatus(bool includeAllOutdated)
        {
            if (!_configService.CommentCheckingEnabled)
            {
                return;
            }

            Console.WriteLine($"[UserService] Checking users (Outdated: {includeAllOutdated})...");
            await CheckOutdatedUsers(includeAllOutdated);
            Console.WriteLine($"[UserService] Users checking finished (All: ) (Outdated: {includeAllOutdated}).");
        }
    }
}