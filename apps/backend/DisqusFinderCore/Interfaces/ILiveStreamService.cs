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
        void PushStream(ThreadBody threadBody, WatchedForum watchedForum);
        void PushStream(IEnumerable<ThreadBody> threadBodies, WatchedForum watchedForum);
        event EventHandler<Comment> CommentReceived;
    }
}