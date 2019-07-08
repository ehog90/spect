using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface ILatestCommentCacheService
    {
        IDictionary<string, Tuple<ThreadBody, DateTime>> LatestThreads { get; }
        Task AddComments(CommentsAndForum commentsAndForum);
        Task AddComment(Comment comment, WatchedForum watchedForum);
    }
}