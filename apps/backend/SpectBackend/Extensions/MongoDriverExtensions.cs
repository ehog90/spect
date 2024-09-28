using MongoDB.Driver;

namespace SpectBackend.Extensions
{
    public static class MongoDriverExtensions
    {
        public static FindOptions<T> AddLimitAndOffset<T>(this FindOptions<T> findOptions, int limit, int offset)
        {
            if (limit != 0)
            {
                findOptions.Limit = limit;
            }

            if (offset != 0)
            {
                findOptions.Skip = offset;
            }

            return findOptions;
        }
    }
}