using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Services;

namespace DisqusFinderCore.Interfaces
{
    public interface ILiveStreamService
    {
        LiveStreamRuntimeStatistics GetRuntimeStatistics();
        Task PushStream(ThreadBody threadBody, WatchedForum watchedForum);
        Task PushStream(IEnumerable<ThreadBody> threadBodies, WatchedForum watchedForum);
        event EventHandler<Comment> CommentReceived;
    }
}