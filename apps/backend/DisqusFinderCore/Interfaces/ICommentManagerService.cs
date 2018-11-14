using DisqusFinderCore.Entities.Intermediate;

namespace DisqusFinderCore.Interfaces
{
    public interface ICommentManagerService
    {
        void PushNewComments(CommentsAndForum commentsData);
    }
}