using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;

namespace DisqusFinderCore.Interfaces
{
    public interface IMediaHandlerService
    {
        Task<List<CommentAndForum>> ProcessMediaForComments(List<CommentAndForum> commentsData);
    }
}