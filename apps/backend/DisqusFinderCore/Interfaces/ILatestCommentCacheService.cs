using System.Collections.Generic;
using System.Reactive.Subjects;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface ILatestCommentCacheService
    {
        List<Comment> SavedComments { get; }
        List<ThreadBody> LatestThreads { get; }
        ISubject<List<CommentAndForum>> NewComments { get; }
        ISubject<List<CommentAndForum>> DupeComments { get; }
        ISubject<List<CommentAndForum>> IncomingComments { get; }
    }
}