using Microsoft.AspNetCore.SignalR;
using SpectBackend.Interfaces.SignalRHubs;

namespace SpectBackend.SignalRHubs
{
    public class VoteEventsHub : Hub<IVoteEventsHub>
    {
    }
}