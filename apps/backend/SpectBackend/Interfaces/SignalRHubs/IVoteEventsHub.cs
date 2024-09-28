using System.Threading.Tasks;
using SpectBackend.Entities.Disqus;

namespace SpectBackend.Interfaces.SignalRHubs
{
    public interface IVoteEventsHub
    {
        Task Vote(DisqusVote vote);
    }
}