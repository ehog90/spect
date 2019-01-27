using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using Microsoft.EntityFrameworkCore.Internal;
using MongoDB.Driver;

namespace DisqusFinderCore.Extensions
{
    public static class UserDataExtensions
    {
        public static async Task<List<BasicUserData>> GetCacheableData(
            this IAsyncCursor<ExtendedUserData> cursor)
        {
            var userData = new List<BasicUserData>();
            while (await cursor.MoveNextAsync())
                foreach (var user in cursor.Current)
                {
                    userData.Add(user.ExtractBasicData());
                }

            return userData;
        }

        public static IEnumerable<BasicUserData> SearchUsers(this List<BasicUserData> cachedUserData,
            string searchString, int limit = 100)
        {
            if (string.IsNullOrEmpty(searchString) || string.IsNullOrWhiteSpace(searchString))
            {
                return new List<BasicUserData>();
            }

            return cachedUserData.Where(x =>
                    x.Keywords.Any(y =>
                        y != null && y.Contains(searchString, StringComparison.InvariantCultureIgnoreCase)))
                .OrderBy(x => Math.Abs(searchString.Length - x.LastKnownNames.DisplayName.Length))
                .Take(limit);
        }
    }
}