using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities
{
    public class UserWatchInfo
    {
        public string UserId { get; set; }
        public WatchedEntity WatchedEntity { get; set; }
    }
}