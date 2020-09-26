using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces.SignalRHubs
{
    public interface ICommentEventsHub
    {
        Task Comment(Comment comment);
    }
}