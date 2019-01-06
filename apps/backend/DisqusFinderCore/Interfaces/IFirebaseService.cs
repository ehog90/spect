using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IFirebaseService
    {
        void Notify(List<Comment> comments, string type);
    }
}