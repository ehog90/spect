using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class User : UserBase
    {
        public Dictionary<string, IEnumerable<UserActivityByForum>> ActivityByForum { get; set; }
        public IEnumerable<Reputation> ReputationHistory { get; set; }
        public UserActivity HourlyStatistics { get; set; }

        public static UserBase FromMongoObject(UserMongo userMongo, bool includeHourlyStat = true,
            string ianaTimeZoneId = "Europe/Budapest")
        {
            User user = new User();
            user.UserID = userMongo.UserID;
            user.Watched = userMongo.Watched;
            user.LastKnownNames = userMongo.LastKnownNames;
            user.Status = userMongo.Status;
            user.Updated = userMongo.Updated;
            user.Blocked = userMongo.Blocked;
            user.Reputation = userMongo.Reputation;
            user.Label = userMongo.Label;
            user.About = userMongo.About;
            user.JoinDate = userMongo.JoinDate;
            user.ActivityByForum = userMongo.ActivityByForum.Aggregate(
                new Dictionary<string, IEnumerable<UserActivityByForum>>(),
                (dictionary, pair) =>
                {
                    dictionary[pair.Key] = pair.Value.Values.OrderByDescending(x => x.LastActivity);
                    return dictionary;
                });
            if (includeHourlyStat)
            {
                user.HourlyStatistics =
                    UserActivity.GetActivityForUserFromUsersData(userMongo.HourlyStatistics, userMongo.UserID,
                        ianaTimeZoneId);
            }

            user.ReputationHistory = userMongo.ReputationHistory.OrderByDescending(x => x.At);
            return user;
        }
    }
}