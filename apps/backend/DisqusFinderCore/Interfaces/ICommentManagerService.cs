using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;

namespace DisqusFinderCore.Interfaces
{
    public interface ICommentManagerService
    {
        Task PushNewComments(CommentsAndForum commentsData);
    }
}