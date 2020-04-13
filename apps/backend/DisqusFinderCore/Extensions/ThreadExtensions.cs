using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Extensions
{
    public static class ThreadExtensions
    {
        public static SavedThread ToSavedThread(this DisqusThread disqusThread)
        {
            return new SavedThread
            {
                CleanTitle = disqusThread.CleanTitle, Created = disqusThread.CreatedAt,
                ForumId = disqusThread.ForumID, Link = disqusThread.Link, SignedLink = disqusThread.SignedLink,
                Slug = disqusThread.Slug, ThreadId = disqusThread.Id, Title = disqusThread.Title,
                Message = disqusThread.RawMessage
            };
        }
    }
}