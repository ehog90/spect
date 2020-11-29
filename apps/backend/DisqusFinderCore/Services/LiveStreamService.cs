using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading.Tasks;
using System.Timers;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.Stream;
using DisqusFinderCore.Interfaces;
using DisqusFinderCore.Interfaces.SignalRHubs;
using DisqusFinderCore.SignalRHubs;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;
using NumberGenerate;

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
        private readonly IDisqusEnricher _disqusEnricher;
        private readonly ILatestCommentCacheService _latestCommentCacheService;
        private readonly IMongoDao _mongoDao;
        private readonly IServiceTest _serviceTest;
        private readonly IDisqusWriteService _disqusWriteService;
        private readonly Timer _restartTimer = new Timer();
        private readonly IPreferenceService _preferenceService;
        private readonly ILogger<LiveStreamService> _logger;
        private readonly IHubContext<CommentEventsHub, ICommentEventsHub> _commentEventsHub;
        private readonly IHubContext<TickEventsHub, ITickEventsHub> _tickEventsHub;
        private readonly IHubContext<VoteEventsHub, IVoteEventsHub> _voteEventsHub;
        private bool _liveDataEnabled;


        public LiveStreamService(IServiceTest serviceTest,
            ILatestCommentCacheService latestCommentCacheService,
            IMongoDao mongoDao,
            IDisqusEnricher disqusEnricher,
            IPreferenceService preferenceService,
            IHubContext<CommentEventsHub, ICommentEventsHub> commentEventsHub,
            IHubContext<TickEventsHub, ITickEventsHub> tickEventsHub,
            IHubContext<VoteEventsHub, IVoteEventsHub> voteEventsHub,
            IDisqusWriteService disqusWriteService, ILogger<LiveStreamService> logger)
        {
            _preferenceService = preferenceService;
            _latestCommentCacheService = latestCommentCacheService;
            _serviceTest = serviceTest;
            _mongoDao = mongoDao;
            _disqusEnricher = disqusEnricher;
            _disqusWriteService = disqusWriteService;
            _logger = logger;
            _commentEventsHub = commentEventsHub;
            _tickEventsHub = tickEventsHub;
            _voteEventsHub = voteEventsHub;

            _restartTimer.Elapsed += OnRestartImerTicked;

            Init();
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

        public async Task PushStream(ThreadBody threadBody, WatchedForum watchedForum)
        {
            if (!_liveDataEnabled)
            {
                return;
            }

            if (!OpenedStreams.ContainsKey(threadBody.ThreadId))
            {
                var liveStreamInstance = new LiveStreamInstance(threadBody, watchedForum);
                OpenedStreams.Add(threadBody.ThreadId, liveStreamInstance);
                await liveStreamInstance.Connect();
                RegisterListeners(liveStreamInstance);
            }
        }

        public async Task PushStream(IEnumerable<ThreadBody> threadBodies, WatchedForum watchedForum)
        {
            foreach (var threadBody in threadBodies) await PushStream(threadBody, watchedForum);
        }

        private async void OnRestartImerTicked(object sender, ElapsedEventArgs e)
        {
            await RestartAllSockets();
            SetUpTimer();
        }

        private void Init()
        {
            CheckNewThreads(TimeSpan.FromHours(6));
            var interval = Observable.Interval(TimeSpan.FromMinutes(1)).StartWith(-1);
            interval.Subscribe(async x =>
            {
                await CheckServiceStatus();
                CloseAllIfNoInternetConnection();
                CheckTimeOutedSockets();
            });
            var intervalForThreads = Observable.Interval(TimeSpan.FromSeconds(40));
            intervalForThreads.Subscribe(x => { CheckNewThreads(TimeSpan.FromMinutes(30)); });
            SetUpTimer();
        }

        //This is for restarting socket in a randomized period between 10 and 15 minutes
        private void SetUpTimer()
        {
            var timeout = GenerateNumber.Generate(600_000, 900_000);
            _restartTimer.Interval = timeout;
            _restartTimer.AutoReset = false;
            _restartTimer.Start();
            _logger.LogInformation($"[Restart Timer set up: {TimeSpan.FromMilliseconds(timeout)}");
        }


        private void OnMessageReceived(object sender, StreamBaseEvent message)
        {
            _allMessagesReceivedInKb += message.MessageSize;
            _allMessagesReceived += 1;
        }

        private async void OnCommentReceived(object sender, StreamCommentEvent commentEvent)
        {
            var enrichedComment = await _disqusEnricher.EnrichWithThread(commentEvent.Comment, commentEvent.ThreadId);
            await _tickEventsHub?.Clients?.All.LiveTick(TickEvent.Of(commentEvent))!;
            await _commentEventsHub?.Clients?.All.Comment(commentEvent.Comment)!;
            await _latestCommentCacheService.AddComment(enrichedComment, commentEvent.WatchedForum);
        }

        private async void OnVoteReceived(object sender, StreamVoteEvent voteEvent)
        {
            await _tickEventsHub.Clients?.All.LiveTick(TickEvent.Of(voteEvent))!;
            await _voteEventsHub.Clients?.All.Vote(voteEvent.Vote)!;
            await _disqusWriteService.HandleVote(voteEvent.Vote);
        }

        private async void OnTypingReceived(object sender, StreamTypingEvent typingEvent)
        {
            //  await SignalrHostedService.HubContext.Clients.All.Typing(typing);
        }

        private async Task CheckServiceStatus()
        {
            _liveDataEnabled = _preferenceService.GetBinaricPreference(SpectPreference.PreferenceType.LIVE_DATA);
            if (!_liveDataEnabled)
            {
                await CloseAll();
            }
        }

        private async void CloseAllIfNoInternetConnection()
        {
            var internetConnectionIsAlive = await _serviceTest.TestInternetConnection();
            if (!internetConnectionIsAlive)
            {
                await CloseAll();
            }
        }

        private async Task CloseAll()
        {
            foreach (var instance in OpenedStreams.Values.ToList())
            {
                await instance.Terminate();
                UnregisterListeners(instance);
            }

            OpenedStreams.Clear();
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

        private async Task RestartAllSockets()
        {
            foreach (var (threadId, instance) in OpenedStreams) await instance.Restart();
        }

        private async void CheckNewThreads(TimeSpan timeSpan)
        {
            if (!_liveDataEnabled)
            {
                return;
            }

            var threadCount = 0;
            var allWatchedForums = await _mongoDao.GetActiveWatchedForumsAsync();
            var lastActiveThreads = await _mongoDao.GetLastActiveThreadsAsync(timeSpan);
            var threadsFromActiveWatchedForums =
                lastActiveThreads.Where(x => allWatchedForums.Exists(y => y.DisqusID == x.ForumId));

            foreach (var thread in threadsFromActiveWatchedForums)
            {
                await PushStream(thread.ToSavedThreadBody(),
                    allWatchedForums.FirstOrDefault(f => f.DisqusID == thread.ForumId));
                ++threadCount;
            }

            _logger.LogInformation($"[Alive streams: {threadCount}]");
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