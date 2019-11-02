using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IUserService
    {
        SortedSet<string> WatchedUsers { get; }
        List<BasicUserData> UsersCache { get; }
        Task PushNewComments(CommentsAndForum commentsAndForum);
        Task CheckOutdatedUsers(bool includeAllOutdated = false);
        void UpdateWatchedUsersAsync();
        Task UpsertUser(string userId);
    }
}