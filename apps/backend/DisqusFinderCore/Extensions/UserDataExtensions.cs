using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using MongoDB.Driver;

namespace DisqusFinderCore.Extensions
{
    public static class UserDataExtensions
    {
        public static async Task<List<MinimalUserData>> GetCacheableData(
            this IAsyncCursor<UserData> cursor)
        {
            var userData = new List<MinimalUserData>();
            while (await cursor.MoveNextAsync())
                foreach (var user in cursor.Current)
                {
                    userData.Add(user.ExtractBasicData());
                }

            return userData;
        }

        public static IEnumerable<MinimalUserData> SearchUsers(this List<MinimalUserData> cachedUserData,
            string searchString, int limit = 100)
        {
            if (string.IsNullOrEmpty(searchString) || string.IsNullOrWhiteSpace(searchString))
            {
                return new List<MinimalUserData>();
            }

            return cachedUserData.Where(x =>
                    x.Keywords.Any(y =>
                        y != null && y.Contains(searchString, StringComparison.InvariantCultureIgnoreCase)))
                .OrderBy(x => Math.Abs(searchString.Length - x.LastKnownNames.DisplayName.Length))
                .Take(limit);
        }
    }
}