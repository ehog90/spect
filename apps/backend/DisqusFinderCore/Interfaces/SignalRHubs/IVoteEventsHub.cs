using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces.SignalRHubs
{
    public interface IVoteEventsHub
    {
        Task Vote(DisqusVote vote);
    }
}