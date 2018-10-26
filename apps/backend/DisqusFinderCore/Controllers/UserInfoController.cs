using System;
using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/user-info")]
    public class UserInfoController : Controller
    {
        private readonly IUserCacheService _userCacheService;
        private readonly IMongoDAO _mongoDao;

        public UserInfoController(IUserCacheService userCacheService, IMongoDAO mongoDao)
        {
            _userCacheService = userCacheService;
            _mongoDao = mongoDao;
        }

        [HttpGet("")]
        public CachedResult<IEnumerable<UserInfo>> GetAllUsers()
        {
            return _userCacheService.UserInfo;
        }

        [HttpGet("user/{userId}")]
        public CachedResult<UserInfo> GetSpecificUserInfo([FromRoute] string userId)
        {
            var userInfo = _userCacheService.UserInfo;
            var user = userInfo.Result.FirstOrDefault(x => x.UserId == userId);
            return new CachedResult<UserInfo>(userInfo.CacheTime, user);
        }

        [HttpPost("bulk")]
        public IEnumerable<UserWatchInfo> GetBulkUserWatchInfo([FromBody] BulkUserInfoRequest bulkUserInfoRequest)
        {
            return _mongoDao.GetBulkUserWatchInfo(bulkUserInfoRequest.UserIds);
        }

        [HttpGet("search")]
        public CachedResult<IEnumerable<UserInfo>> SearchUsers([FromQuery] string searchString, int limit = 100)
        {
            var userInfo = _userCacheService.UserInfo;
            userInfo.Result = userInfo.Result.Search(searchString).Take(limit);
            return userInfo;
        }

        [HttpGet("search-flat")]
        public CachedResult<IEnumerable<UserSearch>> FlatSearchUsers([FromQuery] string searchString, int limit = 100)
        {
            var userInfo = _userCacheService.UserInfo;
            var userSearch = _userCacheService.Users;
            var h24Results = userSearch.Result.Search(searchString);
            var allResults = userInfo.Result
                .Search(searchString)
                .Select(UserSearch.FromUserInfo)
                .Concat(h24Results)
                .GroupBy(x => x.UserId)
                .Select(x => x.OrderByDescending(y => y.LastSeen).First())
                .OrderBy(x => Math.Abs(x.LastDisplayName.Length - searchString.Length))
                .Take(limit);
            userSearch.Result = allResults;
            return userSearch;
        }
    }
}