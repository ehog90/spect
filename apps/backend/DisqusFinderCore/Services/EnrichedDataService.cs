using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using DisqusFinderCore.Utils;
using MongoDB.Driver;

namespace DisqusFinderCore.Services
{
    public class EnrichedDataService : IEnrichedDataService
    {
        private readonly IMongoDao _mongoDao;

        public EnrichedDataService(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


        public async Task<IEnumerable<Comment>> GetCommentsForUserAndHour(IEnumerable<string> userIds, DateTime dateTime,
            string ianaTimeZoneId, string forumId = null)
        {
            var timeZoneInfo = TimeZoneHelper.GetTimeZoneBasedOnIanaFallbackToUtc(ref ianaTimeZoneId);
            dateTime = TimeZoneInfo.ConvertTimeFromUtc(dateTime, timeZoneInfo);
            IEnumerable<Comment>[] allComments = await Task.WhenAll(
                _mongoDao.GetUserCommentsForHour(userIds, dateTime, forumId),
                _mongoDao.GetUserCommentsForHourFromAllComments(userIds, dateTime, forumId));
            return allComments.SelectMany(x => x).GroupBy(x => x.CommentBody.DisqusId)
                .Select(x => x.FirstOrDefault()).OrderByDescending(x => x.CommentBody.Time);
        }

        public UserActivity GetActivityForUserFromUsersData(string userId, string ianaTimeZoneId)
        {
            var timeZoneInfo = TimeZoneHelper.GetTimeZoneBasedOnIanaFallbackToUtc(ref ianaTimeZoneId);
            var commentStats = _mongoDao.FindUser(userId).HourlyStatistics;
            var byDate = commentStats.Keys.Select(key =>
                    Tuple.Create(TimeZoneInfo.ConvertTimeFromUtc(key.ToDateTime(), timeZoneInfo), commentStats[key]))
                .OrderByDescending(x => x.Item1).GroupBy(x => x.Item1.Date).ToList();
            var oldestDate = byDate.Last().Key;
            var userActivity = new UserActivity(userId, ianaTimeZoneId);
            var currentDate = DateTime.Now.Date;
            do
            {
                var onThisDay = byDate.FirstOrDefault(x => x.Key.Date == currentDate.Date);
                if (onThisDay != null)
                {
                    var dailyActivity = new DailyActivity(currentDate);
                    dailyActivity.AddStatEntries(onThisDay);
                    userActivity.DailyActivity.Insert(0, dailyActivity);
                }
                else
                {
                    userActivity.DailyActivity.Insert(0, new DailyActivity(currentDate));
                }

                currentDate = currentDate.AddDays(1);
            } while (currentDate <= oldestDate);

            return userActivity;
        }


        public async Task<UserActivity> GetActivityForUser(string userId, string ianaTimeZoneId)
        {
            var timeZoneInfo = TimeZoneHelper.GetTimeZoneBasedOnIanaFallbackToUtc(ref ianaTimeZoneId);
            var allUserInfoByDate = (await _mongoDao.GetAllCommentsFromWatchedUser(userId)).ToList();
            foreach (var comment in allUserInfoByDate)
            {
                comment.CommentBody.Time = TimeZoneInfo.ConvertTimeFromUtc(comment.CommentBody.Time, timeZoneInfo);
            }

            var userActivity = new UserActivity(userId, ianaTimeZoneId);
            if (allUserInfoByDate.Any())
            {
                var lastDate = allUserInfoByDate.First().CommentBody.Time.Date;
                var minDate = allUserInfoByDate.Last().CommentBody.Time.Date;
                var groupedByDate = allUserInfoByDate.GroupBy(x => x.CommentBody.Time.Date).ToList();
                var date = minDate;
                do
                {
                    var onThisDay = groupedByDate.FirstOrDefault(x => x.Key.Date == date.Date);
                    if (onThisDay != null)
                    {
                        var dailyActivity = new DailyActivity(date);
                        dailyActivity.AddComments(onThisDay);
                        userActivity.DailyActivity.Insert(0, dailyActivity);
                    }
                    else
                    {
                        userActivity.DailyActivity.Insert(0, new DailyActivity(date));
                    }

                    date = date.AddDays(1);
                } while (date.Date <= lastDate.Date);
            }

            return userActivity;
        }
    }
}