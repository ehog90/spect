using System.Collections.Generic;
using System.Threading.Tasks;

namespace DisqusFinderCore.Interfaces
{
    public interface IRedisCacheClient
    {
        Task<HashSet<string>> SearchForUsers(string searchString);
    }
}