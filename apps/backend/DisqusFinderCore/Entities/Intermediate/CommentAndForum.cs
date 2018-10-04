using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class CommentAndForum
    {
        public Comment Comment { get; set; }
        public WatchedForum WatchedForum { get; set; }

        public CommentAndForum(Comment comment, WatchedForum watchedForum)
        {
            Comment = comment;
            WatchedForum = watchedForum;
        }
    }
}