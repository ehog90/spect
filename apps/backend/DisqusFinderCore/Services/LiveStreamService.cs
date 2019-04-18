using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class LiveStreamService : ILiveStreamService
    {
        private static readonly Dictionary<string, LiveStreamInstance> INSTANCES =
            new Dictionary<string, LiveStreamInstance>();

        public LiveStreamService()
        {
            var interval = Observable.Interval(TimeSpan.FromMinutes(1)).StartWith(-1);
            interval.Subscribe(x => RemoveTimeoutedSockets());
        }


        public void PushStream(string threadId, string forumId)
        {
            if (!INSTANCES.ContainsKey(threadId))
            {
                var liveStreamInstance = new LiveStreamInstance(threadId, forumId);
                liveStreamInstance.Connect();
                INSTANCES.Add(threadId, liveStreamInstance);
            }
        }

        public void PushStream(CommentsAndForum commentsAndForum)
        {
            foreach (var comment in commentsAndForum.Comments)
                PushStream(comment.ThreadBody.ThreadId, commentsAndForum.WatchedForum.DisqusID);
        }

        public IEnumerable<LiveStreamMeta> GetMetadataForLiveStreams()
        {
            return INSTANCES.ToList().Select(x => x.Value.Meta).OrderByDescending(x => x.AllMessages)
                .ThenByDescending(x => x.LastActivity).ToList();
        }

        private async void RemoveTimeoutedSockets()
        {
            var removed = new HashSet<string>();
            foreach (var (threadId, instance) in INSTANCES)
            {
                var closed = await instance.TerminateIfTimeouted();
                if (closed) removed.Add(threadId);
            }

            foreach (var toBeRemoved in removed) INSTANCES.Remove(toBeRemoved);
        }
    }
}