using System;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Services;

namespace DisqusFinderCore.Interfaces
{
    public interface ILiveStreamService
    {
        LiveStreamRuntimeStatistics GetRuntimeStatistics();
        event EventHandler<Comment> CommentReceived;
    }
}