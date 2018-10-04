using System;
using System.Linq;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Interfaces;
using DisqusFinderCore.Utils;
using MongoDB.Driver;

namespace DisqusFinderCore.Services
{
    public class EnrichedDataService : IEnrichedDataService
    {
        private readonly IMongoDAO _dao;

        public EnrichedDataService(IMongoDAO dao)
        {
            _dao = dao;
        }

        public UserActivity GetActivityForUser(string userId, string ianaTimeZoneId)
        {
            var timeZoneInfo = TimeZoneHelper.GetTimeZoneBasedOnIanaFallbackToUtc(ref ianaTimeZoneId);
            var allUserInfoByDate = _dao.GetAllCommentsFromWatchedUser(userId).ToEnumerable().ToList();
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
                        var dailyActivity = new UserDailyActivity(date);
                        dailyActivity.AddComments(onThisDay);
                        userActivity.UserDailyActivity.Insert(0, dailyActivity);
                    }
                    else
                    {
                        userActivity.UserDailyActivity.Insert(0, new UserDailyActivity(date));
                    }

                    date = date.AddDays(1);
                } while (date.Date <= lastDate.Date);
            }

            return userActivity;
        }
    }
}