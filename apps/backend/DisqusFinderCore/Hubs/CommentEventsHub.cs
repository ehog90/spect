using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.SignalR;

namespace DisqusFinderCore.Hubs
{
    public class CommentEventsHub : Hub
    {
        public CommentEventsHub()
        {
        }

        public async Task NewMessage(string str)
        {
            await Clients.All.SendAsync("newMessage", str);
        }
    }
}