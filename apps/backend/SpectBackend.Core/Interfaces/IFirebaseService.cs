using System.Collections.Generic;
using System.Threading.Tasks;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IFirebaseService
    {
        Task NotifyAsync(List<Comment> comments, string type);
        Task NotifyAsync(Comment comment, string type);
    }
}