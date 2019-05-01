
using System;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Services;

namespace DisqusFinderCore.Interfaces
{
    public interface ILiveStreamService
    {
        void PushStream(string forumId, string threadId);
        void PushStream(CommentsAndForum commentsAndForum);
        LiveStreamRuntimeStatistics GetRuntimeStatistics();
    }
}