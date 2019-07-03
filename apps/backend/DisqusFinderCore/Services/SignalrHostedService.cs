using System;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Hubs;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Hosting;

namespace DisqusFinderCore.Services
{
    public class SignalrHostedService : IHostedService, IDisposable
    {
        public static IHubContext<CommentEventsHub, ICommentEventsClient> HubContext;

        public SignalrHostedService(IHubContext<CommentEventsHub, ICommentEventsClient> hubContext)
        {
            HubContext = hubContext;
        }

        public Task StartAsync(CancellationToken cancellationToken)
        {
            return Task.CompletedTask;
        }

        public Task StopAsync(CancellationToken cancellationToken)
        {
            return Task.CompletedTask;
        }

        public void Dispose()
        {
        }
    }
}