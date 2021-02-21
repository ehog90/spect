using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IUserService
    {
        Task PushNewComments(CommentsAndForum commentsAndForum);
        Task CheckOutdatedUsers(bool includeAllOutdated = false);
        Task UpsertUser(string userId);
        Task<HashSet<string>> SearchUsers(string searchString);
    }
}