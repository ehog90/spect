using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface ILatestCommentCacheService
    {
        IDictionary<string, Tuple<ThreadBody, DateTime>> LatestThreads { get; }
        Task AddComments(CommentsAndForum commentsAndForum);
        Task AddComment(Comment comment, WatchedForum watchedForum);
    }
}