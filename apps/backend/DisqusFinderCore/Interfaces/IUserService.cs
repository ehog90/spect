using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IUserService
    {
        CachedResult<IEnumerable<UserInfo>> UserInfo { get; }
        CachedResult<IEnumerable<UserSearch>> Users { get; }
        List<UserMongo> WatchedUsers { get; }
        void UpdateWatchedUsers();
        Task PushNewComments(CommentsAndForum commentsAndForum);
    }
}