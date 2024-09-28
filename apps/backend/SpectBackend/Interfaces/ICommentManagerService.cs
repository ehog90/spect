using System.Threading.Tasks;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface ICommentManagerService
    {
        Task PushNewComment(Comment comment);
    }
}