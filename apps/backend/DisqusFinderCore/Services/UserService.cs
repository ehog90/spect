using System;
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
        public List<UserMongo> WatchedUsers { get; private set; }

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

            var timer = Observable.Interval(TimeSpan.FromHours(1)).StartWith(-1);
            timer.Subscribe(OnCacheRebuildTriggered);
        }

        private async Task UpsertUser(string userId)
        {
            var userData = await _userStatusService.GetStatusForUser(userId);
            await _mongoDao.UpsertUser(userId, userData.Item2, userData.Item1);
        }

        public void UpdateWatchedUsers()
        {
            WatchedUsers = _mongoDao.GetWatchedUsers();
        }
        public async void UpdateWatchedUsersAsync()
        {
            WatchedUsers = await _mongoDao.GetWatchedUsersAsync();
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

        public async Task CheckOutdatedUsers()
        {
            var usersToUpdate = await _mongoDao.GetOutdatedUsers();
            foreach (var user in usersToUpdate)
            {
                await UpsertUser(user.UserId);
            }
        }


        private async void OnCacheRebuildTriggered(long obj)
        {
            if (!_configService.CommentCheckingEnabled)
            {
                return;
            }

            Console.WriteLine("[UserService] Checking outdated users...");
            await CheckOutdatedUsers();
            Console.WriteLine("[UserService] Outdated users checking finished.");
        }
    }
}