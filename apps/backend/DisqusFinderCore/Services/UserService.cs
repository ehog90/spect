using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Threading.Tasks.Dataflow;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class UserService : IUserService
    {
        private readonly IConfigService _configService;
        private readonly IMongoDao _mongoDao;
        private readonly IUserStatusService _userStatusService;

        public UserService(
            IMongoDao mongoDao,
            IConfigService configService,
            IUserStatusService userStatusService
        )
        {
            _mongoDao = mongoDao;
            _configService = configService;
            _userStatusService = userStatusService;
            UpdateWatchedUsersAsync();
            var timerOutdated = Observable.Interval(TimeSpan.FromHours(2)).StartWith(-1);
            timerOutdated.Subscribe(_ => CheckUsersStatus(false));
            var timerAll = Observable.Interval(TimeSpan.FromHours(6))
                .StartWith(-1).Delay(TimeSpan.FromMinutes(30));
            timerAll.Subscribe(_ => CheckUsersStatus(true));
            var timerForUsersCache = Observable.Interval(TimeSpan.FromHours(6)).StartWith(-1);
            timerForUsersCache.Subscribe(async _ => await UpdateUsersCache());
        }

        public SortedSet<string> WatchedUsers { get; private set; }
        public List<BasicUserData> UsersCache { get; private set; }
        

        public async void UpdateWatchedUsersAsync()
        {
            WatchedUsers = await _mongoDao.GetWatchedUserIdsIncludeLabelledAsync();
        }

        public async Task PushNewComments(CommentsAndForum commentsAndForum)
        {
            var newCommentsByUser = commentsAndForum.Comments.GroupBy(x => x.CommentBody.Author.UserId).ToList();
            foreach (var commentsByUser in newCommentsByUser)
            {
                if (!await _mongoDao.IsUserSavedAsync(commentsByUser.Key)) await UpsertUser(commentsByUser.Key);
                var commentsByTime = commentsByUser.OrderBy(x => x.CommentBody.Time);
                var commentBlock = new ActionBlock<Comment>(
                    async comment => { await _mongoDao.UpdateUserStatisticsAsync(comment); },
                    new ExecutionDataflowBlockOptions
                    {
                        MaxDegreeOfParallelism = 3
                    });
                commentBlock.PostAll(commentsByTime);
                await commentBlock.Completion;
            }
        }

        public async Task CheckOutdatedUsers(bool includeAllOutdated = false)
        {
            var allWatchedUserIds = (await _mongoDao.GetWatchedUserIdsIncludeLabelledAsync()).ToHashSet();
            var outdatedUserIds = (await _mongoDao.GetOutdatedUsersAsync()).Select(x => x.UserId).ToHashSet();
            var allNeedToCheck =
                includeAllOutdated ? allWatchedUserIds.CreateUnion(outdatedUserIds) : allWatchedUserIds;
            var checkUserBlock = new ActionBlock<string>(
                async userId =>
                {
                    await UpsertUser(userId);
                },
                new ExecutionDataflowBlockOptions
                {
                    MaxDegreeOfParallelism = 3
                });
            checkUserBlock.PostAll(allNeedToCheck);
            await checkUserBlock.Completion;
        }

        public async Task UpsertUser(string userId)
        {
            var userData = await _userStatusService.GetStatusForUser(userId);
            await _mongoDao.UpsertUserAsync(userId, userData.Item2, userData.Item1);
        }

        public async Task UpdateUsersCache()
        {
            var usersCursor = await _mongoDao.GetAllUsersAsync();
            UsersCache = await usersCursor.GetCacheableData();
            Console.WriteLine("[UserService] User cache updated");
        }


        private void CheckUsersStatus(bool includeAllOutdated)
        {
            new Thread(async () =>
            {
                if (_configService.CommentCheckingEnabled)
                {
                    Console.WriteLine($"[UserService] Checking users (Outdated: {includeAllOutdated})...");
                    await CheckOutdatedUsers(includeAllOutdated);
                    Console.WriteLine(
                        $"[UserService] Users checking finished (All: ) (Outdated: {includeAllOutdated}).");
                }
            }).Start();
        }
    }
}