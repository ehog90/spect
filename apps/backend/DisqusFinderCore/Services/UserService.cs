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
        private readonly IMongoDAO _mongoDao;
        private readonly IConfigService _configService;
        private readonly IUserStatusService _userStatusService;

        private DateTime _cacheLastTime;
        private IEnumerable<UserInfo> _userInfo;
        private IEnumerable<UserInfo> _userInfo24Hr;
        private IEnumerable<UserSearch> _users;

        public List<UserMongo> WatchedUsers { get; private set; }

        public UserService(
            IMongoDAO mongoDao,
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
            if (userData.Item2 != null)
            {
                await _mongoDao.UpsertUser(userId, userData.Item2, userData.Item1);
            }
        }

        public void UpdateWatchedUsers()
        {
            WatchedUsers = _mongoDao.GetWatchedUsers();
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

        public CachedResult<IEnumerable<UserInfo>> UserInfo =>
            new CachedResult<IEnumerable<UserInfo>>(_cacheLastTime, _userInfo);

        public CachedResult<IEnumerable<UserInfo>> UserInfo24Hr =>
            new CachedResult<IEnumerable<UserInfo>>(_cacheLastTime, _userInfo24Hr);

        public CachedResult<IEnumerable<UserSearch>> Users =>
            new CachedResult<IEnumerable<UserSearch>>(_cacheLastTime, _users);

        private async void OnCacheRebuildTriggered(long obj)
        {
            if (!_configService.CommentCheckingEnabled)
            {
                return;
            }

            Console.WriteLine("[UserService] Rebuilding cache...");
            _userInfo = await _mongoDao.GetUserData();
            _userInfo24Hr = await _mongoDao.GetUserData24Hr();
            _users = _userInfo.ToSearchResultsWithDedupe(_userInfo24Hr);
            _cacheLastTime = DateTime.Now;
            var usersToUpdate = await _mongoDao.GetOutdatedUsers();
            foreach (var user in usersToUpdate)
            {
                await UpsertUser(user.UserId);
            }

            Console.WriteLine("[UserService] Cache rebuilt.");
        }
    }
}