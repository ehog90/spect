using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api")]
    [Obsolete]
    public class RestApiController : ControllerBase
    {
        private readonly IUserCacheService _userCacheService;
        private readonly IMongoDAO _mongoDao;

        public RestApiController(IMongoDAO mongoDao, IUserCacheService userCacheService)
        {
            _mongoDao = mongoDao;
            _userCacheService = userCacheService;
        }

        [HttpGet("user-info")]
        public CachedResult<IEnumerable<UserInfo>> SearchUsers()
        {
            return _userCacheService.UserInfo;
        }

        [HttpPost("bulk-user-info")]
        public IEnumerable<UserWatchInfo> GetBulkUserWatchInfo([FromBody] BulkUserInfoRequest bulkUserInfoRequest)
        {
            return _mongoDao.GetBulkUserWatchInfo(bulkUserInfoRequest.UserIds);
        }

        [HttpGet("user-info/{userId}")]
        public CachedResult<UserInfo> GetSpecificUserInfo([FromRoute] string userId)
        {
            var userInfo = _userCacheService.UserInfo;
            var user = userInfo.Result.FirstOrDefault(x => x.UserId == userId);
            return new CachedResult<UserInfo>(userInfo.CacheTime, user);
        }

        [HttpGet("user-search")]
        public CachedResult<IEnumerable<UserInfo>> SearchUsers([FromQuery] string searchString, int limit = 100)
        {
            var userInfo = _userCacheService.UserInfo;
            userInfo.Result = userInfo.Result.Search(searchString).Take(limit);
            return userInfo;
        }

        [HttpGet("comment-search/{where}")]
        public async Task<ActionResult<IEnumerable<Comment>>> SearchComments([FromRoute] string where,
            [FromQuery] string searchString,
            int limit = 100)
        {
            if (where.ToUpperInvariant() == "24-HR-COMMENTS")
            {
                var result = await _mongoDao.SearchComments24Hr(searchString.ToSearchCriteria(), limit);
                return new OkObjectResult(result);
            }

            if (where.ToUpperInvariant() == "SAVED-COMMENTS")
            {
                var result = await _mongoDao.SearchCommentsInAll(searchString.ToSearchCriteria(), limit);
                return new OkObjectResult(result);
            }

            return new BadRequestResult();
        }

        [HttpGet("user-search-flat")]
        public CachedResult<IEnumerable<UserSearch>> FlatSearchUsers([FromQuery] string searchString, int limit = 100)
        {
            var userInfo = _userCacheService.UserInfo;
            var userSearch = _userCacheService.Users;
            var h24results = userSearch.Result.Search(searchString);
            var allResults = userInfo.Result
                .Search(searchString)
                .Select(UserSearch.FromUserInfo)
                .Concat(h24results)
                .GroupBy(x => x.UserId)
                .Select(x => x.OrderByDescending(y => y.LastSeen).First())
                .OrderBy(x => Math.Abs(x.LastDisplayName.Length - searchString.Length))
                .Take(limit);
            userSearch.Result = allResults;
            return userSearch;
        }

        [HttpGet("media/all/last-day")]
        public IEnumerable<SavedMediaByForum> GetSavedMediaLastDay()
        {
            return _mongoDao.GetSavedMediaByForums(TimeSpan.FromDays(1));
        }

        [HttpGet("media/by-user/{userId}")]
        public IEnumerable<SavedMediaByForum> GetSavedMediaByUserId([FromRoute] string userId)
        {
            return _mongoDao.GetSavedMediaByUserId(userId);
        }

        [HttpGet("last-regorings")]
        public IEnumerable<Comment> GetLastRegorings([FromQuery] long days = 14, [FromQuery] string forumId = null,
            [FromQuery] int limit = 0, [FromQuery] int offset = 0)
        {
            var timeSpan = TimeSpan.FromDays(days);
            return _mongoDao.GetLatestRegorings(timeSpan, forumId, limit, offset);
        }

        [HttpGet("last-regorings/{userId}")]
        public IEnumerable<Comment> GetRegoringsByUserId([FromRoute] string userId)
        {
            return _mongoDao.GetRegoringsByUser(userId);
        }

        [HttpGet("watched-user-comments/{userId}")]
        public IEnumerable<Comment> GetLastUserComments([FromRoute] string userId, [FromQuery] int limit = 100,
            [FromQuery] int offset = 0)
        {
            return _mongoDao.GetCommentsFromWatchedUserCursor(userId, limit, offset);
        }

        [HttpGet("own-comments")]
        public IEnumerable<Comment> GetOwnComments()
        {
            return _mongoDao.GetOwnComments();
        }

        [HttpGet("pastes")]
        public IEnumerable<CommentWithPastes> GetPastes([FromQuery] int limit = 100)
        {
            return _mongoDao.GetPastes(limit);
        }

        [HttpGet("watch-rules")]
        public IEnumerable<WatchRule> GetWatchRules([FromQuery] int limit = 100)
        {
            return _mongoDao.GetWatchRules();
        }

        [HttpPut("firebase-registration")]
        public void UpdateFirebaseRegistration([FromBody] FirebaseRegistration registration)
        {
            registration.LastSeen = DateTime.Now;
            _mongoDao.UpsertFirebaseRegistration(registration);
        }

        [HttpPut("firebase-registration/{regId}")]
        public ActionResult<FirebaseCheckResponse> TouchFirebaseRegistration([FromRoute] string regId)
        {
            var registration = _mongoDao.TouchFirebaseRegistration(regId);
            if (registration.Exists) return new OkObjectResult(registration);

            return new NotFoundObjectResult(registration);
        }

        [HttpGet("firebase-registration/{regId}")]
        public FirebaseRegistration GetFirebaseRegistration([FromRoute] string regId)
        {
            return _mongoDao.GetFirebaseRegistration(regId);
        }

        [HttpPost("watch-rules")]
        public void AddOrModifyWatchRule([FromBody] WatchRule watchRule)
        {
            _mongoDao.AddOrReplaceWatchRule(watchRule);
        }

        [HttpDelete("firebase-registration/{regId}")]
        public void RemoveFirebaseRegistration([FromRoute] string regId)
        {
            _mongoDao.RemoveFirebaseRegistration(regId);
        }

        [HttpDelete("watch-rules")]
        public void RemoveWatchRule([FromQuery] string slug)
        {
            _mongoDao.RemoveWatchRule(slug);
        }

        [HttpDelete("watched-entities")]
        public void DeleteEntity([FromQuery] string entityId)
        {
            if (entityId == OwnIds.REGOR_ID)
            {
                return;
            }

            _mongoDao.DeleteEntity(entityId);
        }

        [HttpGet("daily-count")]
        public CountByForum GetDailyForumStat()
        {
            return _mongoDao.GetLastDayCommentCounts();
        }

        [HttpGet("saved-comments/watch-rule/{slug}")]
        public IEnumerable<Comment> GetSavedCommentsForWatchRule([FromRoute] string slug,
            [FromQuery] int days = 14, [FromQuery] int limit = 200)
        {
            var timeSpan = TimeSpan.FromDays(days);
            return _mongoDao.GetCommentsForWatchRule(slug, timeSpan, limit);
        }

        [HttpGet("trending-threads")]
        public IEnumerable<TrendingThread> GetTrendingThreads([FromQuery] bool includeComments = false)
        {
            var results = _mongoDao.GetTrendingThreads().ToList();
            if (!includeComments)
            {
                foreach (var trendingThread in results)
                {
                    trendingThread.Comments = null;
                }
            }

            return results;
        }

        [HttpGet("recent-active-users")]
        public IEnumerable<RecentActiveEntry> RecentActiveUsers()
        {
            return _mongoDao.GetRecentActiveUsers();
        }
    }
}