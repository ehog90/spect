using DisqusFinderCore.Interfaces;
using DisqusFinderCore.Interfaces.SignalRHubs;
using Microsoft.AspNetCore.SignalR;

namespace DisqusFinderCore.SignalRHubs
{
    public class CommentEventsHub : Hub<ICommentEventsHub>
    {
    }
}