using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IEnrichedDataService
    {
        Task<UserActivity> GetActivityForUser(string userId, string ianaTimeZoneId);

        Task<IEnumerable<Comment>> GetCommentsForUserAndHour(string userId, DateTime dateTime, string ianaTimeZoneId,
            string forumId = null);

        UserActivity GetActivityForUserFromUsersData(string userId, string ianaTimeZoneId);
    }
}