using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IDataEnricher
    {
        UserActivity GetActivityForUserFromUsersData(string userId, string ianaTimeZoneId);

        Task<IEnumerable<Comment>> GetCommentsForUserAndHour(IEnumerable<string> userIds, DateTime dateTime,
            string ianaTimeZoneId, string forumId = null);
    }
}