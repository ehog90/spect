using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.Stream;

namespace DisqusFinderCore.Interfaces
{
    public interface ICommentEventsClient
    {
        Task Typing(StreamTyping streamTyping);
        Task Comment(Comment comment);
        Task Vote(StreamVote streamVote);
    }
}