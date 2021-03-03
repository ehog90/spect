using System.Collections.Generic;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
    public class CommentsAndForum
    {
        public List<Comment> Comments { get; }
        public WatchedForum WatchedForum { get; }

        public CommentsAndForum(List<Comment> comments, WatchedForum watchedForum)
        {
            Comments = comments;
            WatchedForum = watchedForum;
        }
    }
}