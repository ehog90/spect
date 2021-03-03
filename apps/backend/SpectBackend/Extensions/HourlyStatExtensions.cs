using System;
using System.Linq;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Extensions
{
    public static class HourlyStatExtensions
    {
        private static double PhysiologicalNeedsTime = 712;
        private static int Days = 30;

        public static double CalculateLifeIndexLastMonth(this FullUserData userData)
        {
            var activityForUserFromUsersData = UserActivity.GetActivityForUserFromUsersData(userData.HourlyStatistics,
                userData,
                "Europe/Budapest");
            var allComments = activityForUserFromUsersData.DailyActivity.Where(x =>
                x.Date >= DateTime.Now - TimeSpan.FromDays(Days)).Sum(x => x.AllComments);
            var lifeIndex = (1440D - PhysiologicalNeedsTime) * Days / allComments;
            return lifeIndex;
        }
    }
}