using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.Stream;

namespace DisqusFinderCore.Interfaces
{
    public interface ICommentEventsClient
    {
        Task Typing(StreamTypingEvent streamTypingEvent);
        Task Comment(Comment comment);
        Task Vote(DisqusVote vote);
    }
}