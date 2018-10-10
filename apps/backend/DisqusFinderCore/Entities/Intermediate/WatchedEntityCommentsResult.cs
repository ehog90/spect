using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class WatchedEntityCommentsResult
    {
        public WatchedEntityCommentsResult(WatchedForum watchedForum, IEnumerable<DisqusComment> comments)
        {
            WatchedForum = watchedForum;
            Comments = comments;
        }

        public WatchedForum WatchedForum { get; }
        public IEnumerable<DisqusComment> Comments { get; }
    }
}