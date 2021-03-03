using System.Threading.Tasks;
using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Interfaces
{
    public interface ICommentManagerService
    {
        Task PushNewComments(CommentsAndForum commentsData);
        
        Task PushDupeComments(CommentsAndForum commentsData);
    }
}