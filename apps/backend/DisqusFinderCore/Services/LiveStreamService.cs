using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.Stream;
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
        private static readonly IDictionary<string, LiveStreamInstance> OpenedStreams =
            new ConcurrentDictionary<string, LiveStreamInstance>();

        private static readonly DateTime RunningSince = DateTime.Now;
        private static double _allMessagesReceived;
        private static double _allMessagesReceivedInKb;
        private readonly IServiceTest _serviceTest;
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusFetcher _disqusFetcher;
        private readonly ILatestCommentCacheService _latestCommentCacheService;
        private readonly IDisqusEnricher _disqusEnricher;


        public LiveStreamService(IServiceTest serviceTest,
            ILatestCommentCacheService latestCommentCacheService,
            IMongoDao mongoDao,
            IDisqusEnricher disqusEnricher,
            IDisqusFetcher disqusFetcher)
        {
            _latestCommentCacheService = latestCommentCacheService;
            _serviceTest = serviceTest;
            _disqusFetcher = disqusFetcher;
            _mongoDao = mongoDao;
            _disqusEnricher = disqusEnricher;

            CheckNewThreads(TimeSpan.FromHours(24));


            var interval = Observable.Interval(TimeSpan.FromMinutes(1)).StartWith(-1);
            interval.Subscribe(x =>
            {
                CloseAllIfNoInternetConnection();
                CheckTimeOutedSockets();
            });
            var intervalForThreads = Observable.Interval(TimeSpan.FromSeconds(40));
            intervalForThreads.Subscribe(x => { CheckNewThreads(TimeSpan.FromMinutes(30)); });
        }

        public void PushStream(DisqusThread thread, WatchedForum watchedForum)
        {
            if (!OpenedStreams.ContainsKey(thread.Id))
            {
                var liveStreamInstance = new LiveStreamInstance(thread, watchedForum);
                OpenedStreams.Add(thread.Id, liveStreamInstance);
                liveStreamInstance.Connect();
                RegisterListeners(liveStreamInstance);
            }
        }

        public LiveStreamRuntimeStatistics GetRuntimeStatistics()
        {
            var streamStatistics = OpenedStreams.ToList().Select(x => x.Value.Statistics)
                .OrderByDescending(x => x.AllMessages)
                .ThenByDescending(x => x.LastActivity).ToList();
            return new LiveStreamRuntimeStatistics
            {
                LiveStreamStatistics = streamStatistics, AllMessagesReceived = _allMessagesReceived,
                AllMessagesReceivedInKb = _allMessagesReceivedInKb, RunningSince = RunningSince
            };
        }

        public event EventHandler<Comment> CommentReceived;


        private void OnMessageReceived(object sender, StreamBaseEvent message)
        {
            _allMessagesReceivedInKb += message.MessageSize;
            _allMessagesReceived += 1;
        }

        private async void OnCommentReceived(object sender, StreamCommentEvent commentEvent)
        {
            var enrichedComment = await _disqusEnricher.EnrichWithThread(commentEvent.Comment, commentEvent.ThreadId);
            if (SignalrHostedService.HubContext?.Clients != null)
                await SignalrHostedService.HubContext.Clients.All.Comment(commentEvent.Comment);
            await _latestCommentCacheService.AddComment(enrichedComment, commentEvent.WatchedForum);
            CommentReceived?.Invoke(this, enrichedComment);
        }

        private async void OnVoteReceived(object sender, StreamVoteEvent voteEvent)
        {
            //  await SignalrHostedService.HubContext.Clients.All.Vote(vote);
        }

        private async void OnTypingReceived(object sender, StreamTypingEvent typingEvent)
        {
            //  await SignalrHostedService.HubContext.Clients.All.Typing(typing);
        }

        private async void CloseAllIfNoInternetConnection()
        {
            var internetConnectionIsAlive = await _serviceTest.TestInternetConnection();
            if (!internetConnectionIsAlive)
            {
                foreach (var instance in OpenedStreams.Values.ToList())
                {
                    await instance.Terminate();
                    UnregisterListeners(instance);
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
                    UnregisterListeners(instance);
                    removed.Add(threadId);
                }
            }

            foreach (var toBeRemoved in removed) OpenedStreams.Remove(toBeRemoved);
        }

        private async void CheckNewThreads(TimeSpan timeSpan)
        {
            int threadCount = 0;
            var allWatchedForums = _mongoDao.GetAllWatchedForums();
            foreach (var watchedForum in allWatchedForums)
            {
                var threads =
                    await _disqusFetcher.GetLastThreadsForWatchedForum(timeSpan, watchedForum);
                foreach (var thread in threads)
                {
                    PushStream(thread, watchedForum);
                    ++threadCount;
                }
            }

            Console.WriteLine(
                $"[LiveStreamService] [Alive streams: {threadCount}]");
        }

        private void UnregisterListeners(LiveStreamInstance instance)
        {
            instance.OnCommentReceived -= OnCommentReceived;
            instance.OnCommentReceived -= OnMessageReceived;
            instance.OnVoteReceived -= OnVoteReceived;
            instance.OnVoteReceived -= OnMessageReceived;
            instance.OnTypingReceived -= OnTypingReceived;
            instance.OnTypingReceived -= OnMessageReceived;
        }

        private void RegisterListeners(LiveStreamInstance instance)
        {
            instance.OnCommentReceived += OnCommentReceived;
            instance.OnCommentReceived += OnMessageReceived;
            instance.OnVoteReceived += OnVoteReceived;
            instance.OnVoteReceived += OnMessageReceived;
            instance.OnTypingReceived += OnTypingReceived;
            instance.OnTypingReceived += OnMessageReceived;
        }
    }
}