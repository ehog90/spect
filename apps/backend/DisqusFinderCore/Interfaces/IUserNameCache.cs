using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IUserNameCache
    {
        void Include(BasicUserData basicUserData);
        void Include(IEnumerable<BasicUserData> basicUserDatas);
        HashSet<string> SearchUsers(string prefix);

        bool Updating { get; }
        void Empty();
        void Release();
    }
}