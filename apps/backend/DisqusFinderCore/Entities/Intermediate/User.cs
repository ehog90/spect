using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class User : UserBase
    {
        public Dictionary<string, IEnumerable<UserActivityByForum>> ActivityByForum { get; set; }
        public IEnumerable<UserBenchmark> BenchmarkHistory { get; set; }
        public UserActivity HourlyStatistics { get; set; }


        public ActivityMetrics CalculateActivityMetrics()
        {
            return new ActivityMetrics(HourlyStatistics);
        }

        public static User FromMongoObject(
            UserMongo userMongo,
            string ianaTimeZoneId = "Europe/Budapest",
            bool includeHourlyStat = false,
            bool includeForumActivity = false,
            bool includeBenchmarkHistory = false)
        {
            User user = new User();
            user.UserId = userMongo.UserId;
            user.Watched = userMongo.Watched;
            user.LastKnownNames = userMongo.LastKnownNames;
            user.Status = userMongo.Status;
            user.Updated = userMongo.Updated;
            user.Blocked = userMongo.Blocked;
            user.Benchmark = userMongo.Benchmark;
            user.Label = userMongo.Label;
            user.About = userMongo.About;
            user.JoinDate = userMongo.JoinDate;
            user.LastSeen = userMongo.LastSeen;
            user.CustomName = userMongo.CustomName;
            if (includeForumActivity && userMongo.ActivityByForum != null)
            {
                user.ActivityByForum = userMongo.ActivityByForum.Aggregate(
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
                    UserActivity.GetActivityForUserFromUsersData(userMongo.HourlyStatistics, userMongo,
                        ianaTimeZoneId);
            }

            if (includeBenchmarkHistory)
            {
                if (userMongo.BenchmarkHistory != null)
                {
                    user.BenchmarkHistory = userMongo.BenchmarkHistory.OrderByDescending(x => x.At);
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