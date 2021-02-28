using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IRedisCacheClient
    {
        Task<HashSet<string>> SearchForUsers(string searchString);
        
        Task UpdateUser(string userId);
        
        Task<List<UserData>> GetUserData(HashSet<string> userIds);
    }
}