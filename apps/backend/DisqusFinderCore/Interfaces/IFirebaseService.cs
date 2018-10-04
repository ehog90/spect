using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IFirebaseService
    {
        void NotifyRegoring(List<Comment> comments);
        void NotifyPastes(List<Comment> comments);
    }
}