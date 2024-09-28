using System.Threading.Tasks;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces.SignalRHubs
{
    public interface ICommentEventsHub
    {
        Task Comment(Comment comment);
    }
}