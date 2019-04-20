using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class LiveStreamRuntimeStatistics
    {
        public double AllMessagesReceived { get; set; }
        public double AllMessagesReceivedInKb { get; set; }
        public DateTime RunningSince { get; set; }
        public IEnumerable<LiveStreamStatistics> LiveStreamStatistics { get; set; }
    }

    public class LiveStreamService : ILiveStreamService
    {
        private static readonly Dictionary<string, LiveStreamInstance> OpenedStreams =
            new Dictionary<string, LiveStreamInstance>();

        private static readonly DateTime _runningSince = DateTime.Now;
        private static double _allMessagesReceived;
        private static double _allMessagesReceivedInKb;

        private readonly IServiceTest _serviceTest;

        public LiveStreamService(IServiceTest serviceTest)
        {
            _serviceTest = serviceTest;
            var interval = Observable.Interval(TimeSpan.FromMinutes(1)).StartWith(-1);
            interval.Subscribe(x =>
            {
                CloseAllIfNoInternetConnection();
                CheckTimeOutedSockets();
            });
        }

        public void PushStream(string threadId, string forumId)
        {
            if (!OpenedStreams.ContainsKey(threadId))
            {
                var liveStreamInstance = new LiveStreamInstance(threadId, forumId);
                liveStreamInstance.Connect();
                liveStreamInstance.OnMessageReceived += OnMessageReceived;
                OpenedStreams.Add(threadId, liveStreamInstance);
            }
        }

        public void PushStream(CommentsAndForum commentsAndForum)
        {
            foreach (var comment in commentsAndForum.Comments)
                PushStream(comment.ThreadBody.ThreadId, commentsAndForum.WatchedForum.DisqusID);
        }

        public LiveStreamRuntimeStatistics GetRuntimeStatistics()
        {
            var streamStatistics = OpenedStreams.ToList().Select(x => x.Value.Statistics)
                .OrderByDescending(x => x.AllMessages)
                .ThenByDescending(x => x.LastActivity).ToList();
            return new LiveStreamRuntimeStatistics
            {
                LiveStreamStatistics = streamStatistics, AllMessagesReceived = _allMessagesReceived,
                AllMessagesReceivedInKb = _allMessagesReceivedInKb, RunningSince = _runningSince
            };
        }

        private void OnMessageReceived(object sender, double size)
        {
            _allMessagesReceivedInKb += size;
            _allMessagesReceived += 1;
        }

        private async void CloseAllIfNoInternetConnection()
        {
            var internetConnectionIsAlive = await _serviceTest.TestInternetConnection();
            if (!internetConnectionIsAlive)
            {
                foreach (var (_, instance) in OpenedStreams)
                {
                    await instance.Terminate();
                    instance.OnMessageReceived -= OnMessageReceived;
                }

                OpenedStreams.Clear();
            }
        }

        private async void CheckTimeOutedSockets()
        {
            var removed = new HashSet<string>();
            foreach (var (threadId, instance) in OpenedStreams)
            {
                var closed = await instance.TerminateIfTimeouted();
                if (closed)
                {
                    instance.OnMessageReceived -= OnMessageReceived;
                    removed.Add(threadId);
                }
            }

            foreach (var toBeRemoved in removed) OpenedStreams.Remove(toBeRemoved);
        }
    }
}