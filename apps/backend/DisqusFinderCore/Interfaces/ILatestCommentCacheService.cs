using System.Collections.Generic;
using System.Reactive.Subjects;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface ILatestCommentCacheService
    {
        List<ThreadBody> LatestThreads { get; }
        void PushNewComments(CommentsAndForum commentsAndForum);
    }
}