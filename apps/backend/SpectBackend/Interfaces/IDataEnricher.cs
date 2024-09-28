using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IDataEnricher
    {
        Task<UserActivity> GetActivityForUserFromUsersDataAsync(string userId, string ianaTimeZoneId);

        Task<List<Comment>> GetCommentsForUserAndHour(ISet<string> userIds, DateTime dateTime,
            string ianaTimeZoneId, string forumId = null);
    }
}