using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Services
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
            string ianaTimeZoneId, string forumId = null, CancellationToken cancellationToken = default)
        {
            var timeZoneInfo = TimeZoneHelper.GetTimeZoneBasedOnIanaFallbackToUtc(ref ianaTimeZoneId);
            dateTime = TimeZoneInfo.ConvertTimeFromUtc(dateTime, timeZoneInfo);
            var allComments = await Task.WhenAll(
                _mongoDao.GetUserCommentsForHourAsync(cancellationToken, userIds, dateTime, forumId),
                _mongoDao.GetUserCommentsForHourFromAllCommentsAsync(cancellationToken, userIds, dateTime,
                    forumId));
            return allComments.SelectMany(x => x).GroupBy(x => x.CommentBody.DisqusId)
                .Select(x => x.FirstOrDefault()).Where(x => x != null).OrderByDescending(x => x?.CommentBody.Time)
                .ToList();
        }

        public async Task<UserActivity> GetActivityForUserFromUsersDataAsync(string userId, string ianaTimeZoneId,
            CancellationToken cancellationToken = default)
        {
            var timeZoneInfo = TimeZoneHelper.GetTimeZoneBasedOnIanaFallbackToUtc(ref ianaTimeZoneId);
            var commentStats = (await _mongoDao.FindUserAsync(userId, cancellationToken)).HourlyStatistics;
            var byDate = commentStats.Keys.Select(key =>
                    Tuple.Create(TimeZoneInfo.ConvertTimeFromUtc(key.UnixToDateTime(), timeZoneInfo),
                        commentStats[key]))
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