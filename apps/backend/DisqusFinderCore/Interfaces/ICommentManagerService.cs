using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface ICommentManagerService
    {
        Task PushNewComments(CommentsAndForum commentsData);
        
        Task PushDupeComments(CommentsAndForum commentsData);
    }
}