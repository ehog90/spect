using System.Collections.Generic;
using System.Threading.Tasks;
using SpectBackend.Entities.Mongo;
using SpectBackend.Services;

namespace SpectBackend.Interfaces
{
    public interface ILiveStreamService
    {
        LiveStreamRuntimeStatistics GetRuntimeStatistics();
        Task PushStream(IEnumerable<ThreadBody> threadBodies, WatchedForum watchedForum);
    }
}