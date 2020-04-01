using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IFirebaseService
    {
        Task NotifyAsync(List<Comment> comments, string type);
    }
}