using System.Threading.Tasks;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IMediaHandlerService
    {
        Task<CommentsAndForum> ProcessMediaForComments(CommentsAndForum commentsAndForum);
        Task<Comment> ProcessMediaForComment(Comment comment);

        public void UnlinkMedia(string name);
    }
}