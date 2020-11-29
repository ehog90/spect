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
using Microsoft.Extensions.Logging;

namespace DisqusFinderCore.Services
{
    public class UserService : IUserService
    {
        private readonly IConfigService _configService;
        private readonly IMongoDao _mongoDao;
        private readonly IUserStatusService _userStatusService;
        private readonly IUserNameCache _userNameCache;
        private readonly ILogger<UserService> _logger;

        public UserService(
            IMongoDao mongoDao,
            IConfigService configService,
            IUserStatusService userStatusService,
            IUserNameCache userNameCache,
            ILogger<UserService> logger
        )
        {
            _mongoDao = mongoDao;
            _configService = configService;
            _userStatusService = userStatusService;
            _userNameCache = userNameCache;
            _logger = logger;

            var timerOutdated = Observable.Interval(TimeSpan.FromHours(2)).StartWith(-1);
            timerOutdated.Subscribe(_ => CheckUsersStatus(false));
            var timerAll = Observable.Interval(TimeSpan.FromHours(6))
                .StartWith(-1).Delay(TimeSpan.FromMinutes(30));
            timerAll.Subscribe(_ =>
            {
                CheckUsersStatus(true);
                PopulateUserNameCache();
            });
            PopulateUserNameCache();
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
                await commentBlock.PostAllAndWait(commentsByTime);
            }
        }

        public async Task CheckOutdatedUsers(bool includeAllOutdated = false)
        {
            var outdatedUsersCursor = await _mongoDao.GetOutdatedUsersCursoredAsync();
            while (await outdatedUsersCursor.MoveNextAsync())
            {
                var checkUserBlock = new ActionBlock<string>(
                    async userId => { await UpsertUser(userId); },
                    new ExecutionDataflowBlockOptions
                    {
                        MaxDegreeOfParallelism = 3
                    });
                var cursorBatch = outdatedUsersCursor.Current;
                var ids = cursorBatch.Select(x => x.UserId).ToHashSet();
                await checkUserBlock.PostAllAndWait(ids);
            }
        }

        public async Task UpsertUser(string userId)
        {
            var userData = await _userStatusService.GetStatusForUser(userId);
            await _mongoDao.UpsertUserAsync(userId, userData.Item2, userData.Item1);
        }

        public HashSet<string> SearchUsers(string prefix)
        {
            return _userNameCache.SearchUsers(prefix);
        }

        private void CheckUsersStatus(bool includeAllOutdated)
        {
            new Thread(async () =>
            {
                if (_configService.CommentCheckingEnabled)
                {
                    _logger.LogInformation($"Checking users (Outdated: {includeAllOutdated})...");
                    await CheckOutdatedUsers(includeAllOutdated);
                    _logger.LogInformation($"Users checking finished (All: ) (Outdated: {includeAllOutdated}).");
                }
            }).Start();
        }

        private void PopulateUserNameCache()
        {
            new Thread(async () =>
            {
                _userNameCache.Empty();
                var cursor = await _mongoDao.GetAllUsersCursoredAsync(CancellationToken.None);
                while (await cursor.MoveNextAsync())
                {
                    _userNameCache.Include(cursor.Current);
                }

                _userNameCache.Release();
            }).Start();
        }
    }
}