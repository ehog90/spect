using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using DisqusFinderCore.Utils;
using MongoDB.Driver;

namespace DisqusFinderCore.Services
{
    public class DataEnricher : IDataEnricher
    {
        private readonly IMongoDao _mongoDao;

        public DataEnricher(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


        public async Task<List<Comment>> GetCommentsForUserAndHour(ISet<string> userIds,
            DateTime dateTime,
            string ianaTimeZoneId, string forumId = null)
        {
            var timeZoneInfo = TimeZoneHelper.GetTimeZoneBasedOnIanaFallbackToUtc(ref ianaTimeZoneId);
            dateTime = TimeZoneInfo.ConvertTimeFromUtc(dateTime, timeZoneInfo);
            var allComments = await Task.WhenAll(
                _mongoDao.GetUserCommentsForHourAsync(CancellationToken.None, userIds, dateTime, forumId),
                _mongoDao.GetUserCommentsForHourFromAllCommentsAsync(CancellationToken.None, userIds, dateTime,
                    forumId));
            return allComments.SelectMany(x => x).GroupBy(x => x.CommentBody.DisqusId)
                .Select(x => x.FirstOrDefault()).OrderByDescending(x => x.CommentBody.Time).ToList();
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
    }
}