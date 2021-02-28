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
        private readonly ILogger<UserService> _logger;
        private readonly IRedisCacheClient _redisCacheClient;


        public UserService(
            IMongoDao mongoDao,
            IConfigService configService,
            IUserStatusService userStatusService,
            ILogger<UserService> logger,
            IRedisCacheClient redisCacheClient
        )
        {
            _mongoDao = mongoDao;
            _configService = configService;
            _userStatusService = userStatusService;
            _logger = logger;
            _redisCacheClient = redisCacheClient;

            var timerOutdated = Observable.Interval(TimeSpan.FromHours(2)).StartWith(-1);
            timerOutdated.Subscribe(_ => CheckUsersStatus(false));
            var timerAll = Observable.Interval(TimeSpan.FromHours(6))
                .StartWith(-1).Delay(TimeSpan.FromMinutes(30));
            timerAll.Subscribe(_ => { CheckUsersStatus(true); });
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
            var (entityStatus, userData) = await _userStatusService.GetStatusForUser(userId);
            await _mongoDao.UpsertUserAsync(userId, userData, entityStatus);
            await _redisCacheClient.UpdateUser(userId);
        }

        public async Task<HashSet<string>> SearchUsers(string searchString)
        {
            return await _redisCacheClient.SearchForUsers(searchString);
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
    }
}