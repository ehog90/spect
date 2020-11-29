using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class ExtendedUser : ExtendedUserData
    {
        public Dictionary<string, IEnumerable<UserActivityByForum>> ActivityByForum { get; set; }
        public IEnumerable<UserBenchmark> BenchmarkHistory { get; set; }
        public UserActivity HourlyStatistics { get; set; }


        public ActivityMetrics CalculateActivityMetrics()
        {
            return new ActivityMetrics(HourlyStatistics);
        }

        public static ExtendedUser FromMongoObject(
            FullExtendedUserData fullExtendedUserData,
            string ianaTimeZoneId = "Europe/Budapest",
            bool includeHourlyStat = false,
            bool includeForumActivity = false,
            bool includeBenchmarkHistory = false)
        {
            ExtendedUser extendedUser = new ExtendedUser();
            extendedUser.UserId = fullExtendedUserData.UserId;
            extendedUser.LastKnownNames = fullExtendedUserData.LastKnownNames;
            extendedUser.Status = fullExtendedUserData.Status;
            extendedUser.Updated = fullExtendedUserData.Updated;
            extendedUser.Blocked = fullExtendedUserData.Blocked;
            extendedUser.Flagbot = fullExtendedUserData.Flagbot;
            extendedUser.Benchmark = fullExtendedUserData.Benchmark;
            extendedUser.Label = fullExtendedUserData.Label;
            extendedUser.About = fullExtendedUserData.About;
            extendedUser.LifeIndex = fullExtendedUserData.LifeIndex;
            extendedUser.JoinDate = fullExtendedUserData.JoinDate;
            extendedUser.LastSeen = fullExtendedUserData.LastSeen;
            extendedUser.CustomName = fullExtendedUserData.CustomName;
            if (includeForumActivity && fullExtendedUserData.ActivityByForum != null)
            {
                extendedUser.ActivityByForum = fullExtendedUserData.ActivityByForum.Aggregate(
                    new Dictionary<string, IEnumerable<UserActivityByForum>>(),
                    (dictionary, pair) =>
                    {
                        dictionary[pair.Key] = pair.Value.Values.OrderByDescending(x => x.LastActivity);
                        return dictionary;
                    });
            }

            if (includeHourlyStat)
            {
                extendedUser.HourlyStatistics =
                    UserActivity.GetActivityForUserFromUsersData(fullExtendedUserData.HourlyStatistics, fullExtendedUserData,
                        ianaTimeZoneId);
            }

            if (includeBenchmarkHistory)
            {
                if (fullExtendedUserData.BenchmarkHistory != null)
                {
                    extendedUser.BenchmarkHistory = fullExtendedUserData.BenchmarkHistory.OrderByDescending(x => x.At);
                }
                else
                {
                    extendedUser.BenchmarkHistory = new List<UserBenchmark>();
                }
            }

            return extendedUser;
        }
    }
}