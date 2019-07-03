using System.Threading.Tasks;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.SignalR;

namespace DisqusFinderCore.Hubs
{
    public class CommentEventsHub : Hub<ICommentEventsClient>
    {
    }
}