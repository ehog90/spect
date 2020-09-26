using DisqusFinderCore.Interfaces;
using DisqusFinderCore.Interfaces.SignalRHubs;
using Microsoft.AspNetCore.SignalR;

namespace DisqusFinderCore.SignalRHubs
{
    public class VoteEventsHub : Hub<IVoteEventsHub>
    {
    }
}