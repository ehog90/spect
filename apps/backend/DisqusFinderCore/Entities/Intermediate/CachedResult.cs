using System;

namespace DisqusFinderCore.Entities
{
    public class CachedResult<T>
    {
        public CachedResult(DateTime cacheTime, T result)
        {
            CacheTime = cacheTime;
            Result = result;
        }

        public DateTime CacheTime { get; set; }
        public T Result { get; set; }
    }
}