using System.Collections.Generic;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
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