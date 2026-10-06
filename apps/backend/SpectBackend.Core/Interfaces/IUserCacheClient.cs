using System.Collections.Generic;
using System.Threading.Tasks;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IRedisCacheClient
    {
        Task<HashSet<string>> SearchForUsers(string searchString);
        Task<List<UserData>> GetUserData(HashSet<string> userIds);
    }
}