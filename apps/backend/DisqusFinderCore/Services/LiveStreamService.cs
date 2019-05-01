using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Stream;
using DisqusFinderCore.Hubs;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.SignalR;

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

        private static readonly DateTime RunningSince = DateTime.Now;
        private static double _allMessagesReceived;
        private static double _allMessagesReceivedInKb;
        private readonly IServiceTest _serviceTest;
        private readonly IHubContext<CommentEventsHub> _commentEventsHub;

        public LiveStreamService(IServiceTest serviceTest, IHubContext<CommentEventsHub> commentEventsHub)
        {
            _serviceTest = serviceTest;
            _commentEventsHub = commentEventsHub;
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
                RegisterListeners(liveStreamInstance);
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
                AllMessagesReceivedInKb = _allMessagesReceivedInKb, RunningSince = RunningSince
            };
        }


        private void OnMessageReceived(object sender, StreamBase message)
        {
            _allMessagesReceivedInKb += message.MessageSize;
            _allMessagesReceived += 1;
        }

        private void OnPostReceived(object sender, StreamPost post)
        {
            //  Console.WriteLine($"Post received, size: {post.MessageSize}");
        }

        private void OnVoteReceived(object sender, StreamVote vote)
        {
            //  Console.WriteLine($"Vote received, size: {vote.MessageSize}");
        }

        private void OnTypingReceived(object sender, StreamTyping typing)
        {
            // Console.WriteLine($"Typing received, size: {typing.MessageSize}");
        }

        private async void CloseAllIfNoInternetConnection()
        {
            var internetConnectionIsAlive = await _serviceTest.TestInternetConnection();
            if (!internetConnectionIsAlive)
            {
                foreach (var (_, instance) in OpenedStreams)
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

        private void UnregisterListeners(LiveStreamInstance instance)
        {
            instance.OnPostReceived -= OnPostReceived;
            instance.OnPostReceived -= OnMessageReceived;
            instance.OnVoteReceived -= OnVoteReceived;
            instance.OnVoteReceived -= OnMessageReceived;
            instance.OnTypingReceived -= OnTypingReceived;
            instance.OnTypingReceived -= OnMessageReceived;
        }

        private void RegisterListeners(LiveStreamInstance instance)
        {
            instance.OnPostReceived += OnPostReceived;
            instance.OnPostReceived += OnMessageReceived;
            instance.OnVoteReceived += OnVoteReceived;
            instance.OnVoteReceived += OnMessageReceived;
            instance.OnTypingReceived += OnTypingReceived;
            instance.OnTypingReceived += OnMessageReceived;
            instance.TypingEvents.Subscribe(t =>
            {
                Console.WriteLine("Typing");
                _commentEventsHub.Clients.All.SendAsync("newMessage", t);
            });
        }
    }
}