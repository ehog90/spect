using System.Collections.Generic;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IUserService
    {
        CachedResult<IEnumerable<UserInfo>> UserInfo { get; }
        CachedResult<IEnumerable<UserInfo>> UserInfo24Hr { get; }
        CachedResult<IEnumerable<UserSearch>> Users { get; }
        
    }
}