using System.Threading.Tasks;
using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Interfaces
{
    public interface IMediaHandlerService
    {
        Task<CommentsAndForum> ProcessMediaForComments(CommentsAndForum commentsAndForum);

        public void UnlinkMedia(string name);
    }
}