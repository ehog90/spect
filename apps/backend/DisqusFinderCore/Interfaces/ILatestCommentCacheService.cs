using System;
using System.Collections.Generic;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface ILatestCommentCacheService
    {
        IDictionary<string, Tuple<ThreadBody, DateTime>> LatestThreads { get; }
        void PushNewComments(CommentsAndForum commentsAndForum);
    }
}