using System.Threading.Tasks;
using DisqusFinderCore.Entities.Intermediate;

namespace DisqusFinderCore.Interfaces.SignalRHubs
{
    public interface ITickEventsHub
    {
        Task LiveTick(TickEvent tickEvent);
    }
}