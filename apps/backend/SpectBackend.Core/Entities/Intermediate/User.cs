using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
    public class User : UserData
    {
        public Dictionary<string, IEnumerable<UserActivityByForum>> ActivityByForum { get; set; }
        public IEnumerable<UserBenchmark> BenchmarkHistory { get; set; }
        public UserActivity HourlyStatistics { get; set; }

        public static User FromMongoObject(
            FullUserData fullUserData,
            string ianaTimeZoneId = "Europe/Budapest",
            bool includeHourlyStat = false,
            bool includeForumActivity = false,
            bool includeBenchmarkHistory = false)
        {
            User user = new User();
            user.UserId = fullUserData.UserId;
            user.LastKnownNames = fullUserData.LastKnownNames;
            user.Status = fullUserData.Status;
            user.Updated = fullUserData.Updated;
            user.Blocked = fullUserData.Blocked;
            user.DisqusBlocked = fullUserData.DisqusBlocked;
            user.Li = fullUserData.Li;
            user.Flagbot = fullUserData.Flagbot;
            user.Benchmark = fullUserData.Benchmark;
            user.Label = fullUserData.Label;
            user.About = fullUserData.About;
            user.JoinDate = fullUserData.JoinDate;
            user.LastSeen = fullUserData.LastSeen;
            user.CustomName = fullUserData.CustomName;
            user.OtherNames = fullUserData.OtherNames;
            if (includeForumActivity && fullUserData.ActivityByForum != null)
            {
                user.ActivityByForum = fullUserData.ActivityByForum.Aggregate(
                    new Dictionary<string, IEnumerable<UserActivityByForum>>(),
                    (dictionary, pair) =>
                    {
                        dictionary[pair.Key] = pair.Value.Values.OrderByDescending(x => x.LastActivity);
                        return dictionary;
                    });
            }

            if (includeHourlyStat)
            {
                user.HourlyStatistics =
                    UserActivity.GetActivityForUserFromUsersData(fullUserData.HourlyStatistics, fullUserData,
                        ianaTimeZoneId);
            }

            if (includeBenchmarkHistory)
            {
                if (fullUserData.BenchmarkHistory != null)
                {
                    user.BenchmarkHistory = fullUserData.BenchmarkHistory.OrderByDescending(x => x.At);
                }
                else
                {
                    user.BenchmarkHistory = new List<UserBenchmark>();
                }
            }

            return user;
        }
    }
}