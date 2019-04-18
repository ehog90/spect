using System.Collections.Generic;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Services;

namespace DisqusFinderCore.Interfaces
{
    public interface ILiveStreamService
    {
        void PushStream(string forumId, string threadId);
        void PushStream(CommentsAndForum commentsAndForum);
        IEnumerable<LiveStreamMeta> GetMetadataForLiveStreams();
    }
}