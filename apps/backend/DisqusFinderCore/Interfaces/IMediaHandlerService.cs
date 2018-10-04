using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;

namespace DisqusFinderCore.Interfaces
{
    public interface IMediaHandlerService
    {
        Task<List<CommentAndForum>> ProcessMediaForComments(List<CommentAndForum> commentsData);
    }
}