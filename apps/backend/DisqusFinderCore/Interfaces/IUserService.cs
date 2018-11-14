using System.Collections.Generic;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IUserService
    {
        CachedResult<IEnumerable<UserInfo>> UserInfo { get; }
        CachedResult<IEnumerable<UserSearch>> Users { get; }
        void PushNewComments(CommentsAndForum commentsAndForum);
    }
}