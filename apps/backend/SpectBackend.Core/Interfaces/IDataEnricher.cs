using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IDataEnricher
    {
        Task<UserActivity> GetActivityForUserFromUsersDataAsync(string userId, string ianaTimeZoneId,
            CancellationToken cancellationToken = default);

        Task<List<Comment>> GetCommentsForUserAndHour(ISet<string> userIds, DateTime dateTime,
            string ianaTimeZoneId, string forumId = null, CancellationToken cancellationToken = default);
    }
}