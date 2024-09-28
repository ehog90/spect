using System.Threading.Tasks;
using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Interfaces.SignalRHubs
{
    public interface ITickEventsHub
    {
        Task LiveTick(TickEvent tickEvent);
    }
}