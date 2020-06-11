using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;

namespace DisqusFinderCore.Interfaces
{
    public interface IMediaHandlerService
    {
        Task<CommentsAndForum> ProcessMediaForComments(CommentsAndForum commentsAndForum);

        public void UnlinkMedia(string name);
    }
}