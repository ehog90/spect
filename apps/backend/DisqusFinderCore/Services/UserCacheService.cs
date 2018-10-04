using System;
using System.Collections.Generic;
using System.Reactive.Linq;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class UserCacheService : IUserCacheService
    {
        private readonly IMongoDAO _mongoDao;
        private DateTime _cacheLastTime;
        private IEnumerable<UserInfo> _userInfo;
        private IEnumerable<UserInfo> _userInfo24Hr;
        private IEnumerable<UserSearch> _users;


        public UserCacheService(IMongoDAO mongoDao)
        {
            _mongoDao = mongoDao;
            var timer = Observable.Interval(TimeSpan.FromHours(1));
            timer.Subscribe(OnCacheRebuildTriggered);
            OnCacheRebuildTriggered(0);
        }

        public CachedResult<IEnumerable<UserInfo>> UserInfo =>
            new CachedResult<IEnumerable<UserInfo>>(_cacheLastTime, _userInfo);

        public CachedResult<IEnumerable<UserInfo>> UserInfo24Hr =>
            new CachedResult<IEnumerable<UserInfo>>(_cacheLastTime, _userInfo24Hr);

        public CachedResult<IEnumerable<UserSearch>> Users =>
            new CachedResult<IEnumerable<UserSearch>>(_cacheLastTime, _users);

        private async void OnCacheRebuildTriggered(long obj)
        {
            Console.WriteLine("[UserCacheService] Rebuilding cache...");
            _userInfo = await _mongoDao.GetUserData();
            _userInfo24Hr = await _mongoDao.GetUserData24Hr();
            _users = _userInfo.ToSearchResultsWithDedupe(_userInfo24Hr);
            _cacheLastTime = DateTime.Now;
            Console.WriteLine("[UserCacheService] Cache rebuilt.");
        }
    }
}