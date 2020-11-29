using System;
using System.Net.WebSockets;
using System.Reactive.Subjects;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.Stream;
using DisqusFinderCore.Extensions;
using Microsoft.Extensions.Logging;
using Newtonsoft.Json.Linq;

namespace DisqusFinderCore.Services
{
    public class LiveStreamStatistics
    {
        public int AllMessages { get; set; }
        public string ThreadId { get; set; }
        public string ForumId { get; set; }

        public double AllReceivedInKb { get; set; }
        public DateTime LastActivity { get; set; }
    }

    public class LiveStreamInstance
    {
        private static readonly TimeSpan Timeout = TimeSpan.FromHours(1);
        private int _allMessages;
        private double _allReceivedInKb;
        private DateTime _lastActivity = DateTime.Now;
        private ClientWebSocket _webSocketConnection;


        public LiveStreamInstance(ThreadBody threadBody, WatchedForum watchedForum)
        {
            Thread = threadBody;
            WatchedForum = watchedForum;
            SetUpConnection();
        }

        public bool IsConnectionAlive =>
            _webSocketConnection?.State == WebSocketState.Open ||
            _webSocketConnection?.State == WebSocketState.CloseSent;

        public bool Timeouted => !IsConnectionAlive || DateTime.Now.Subtract(Timeout) > _lastActivity;
        public ThreadBody Thread { get; }

        public WatchedForum WatchedForum { get; }

        public LiveStreamStatistics Statistics => new LiveStreamStatistics
        {
            ForumId = WatchedForum.DisqusID,
            ThreadId = Thread.ThreadId,
            AllMessages = _allMessages,
            LastActivity = _lastActivity,
            AllReceivedInKb = _allReceivedInKb
        };

        public event EventHandler<StreamCommentEvent> OnCommentReceived;
        public event EventHandler<StreamVoteEvent> OnVoteReceived;
        public event EventHandler<StreamTypingEvent> OnTypingReceived;


        private void SetUpConnection()
        {
            _webSocketConnection = new ClientWebSocket();
            _webSocketConnection.Options.SetRequestHeader("User-Agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, " +
                "like Gecko) Chrome/73.0.3683.103 Safari/537.36");
            _webSocketConnection.Options.SetRequestHeader("Host",
                "realtime.services.disqus.com");
            _webSocketConnection.Options.SetRequestHeader("Origin",
                "http://disqus.com");
        }

        public async Task Connect()
        {
            try
            {
                await _webSocketConnection.ConnectAsync(
                    new Uri($"ws://realtime.services.disqus.com/ws/2/thread/{Thread.ThreadId}?"),
                    CancellationToken.None);
                ReceiveData();
            }
            catch (Exception e)
            {
                Console.WriteLine(e);
            }
        }

        public async Task<bool> TerminateIfTimeouted()
        {
            if (Timeouted)
            {
                await Terminate();
                return true;
            }

            return false;
        }

        public async Task Restart()
        {
            await Terminate();
            await Connect();
        }

        public async Task Terminate()
        {
            try
            {
                if (_webSocketConnection != null)
                    await _webSocketConnection?.CloseAsync(WebSocketCloseStatus.NormalClosure, string.Empty,
                        CancellationToken.None);
            }
            catch (Exception e)
            {
            }
        }

        private async void ReceiveData()
        {
            try
            {
                var recvBuffer = new byte[500 * 1024];
                while (IsConnectionAlive)
                    try
                    {
                        var result = await _webSocketConnection.ReceiveAsync(new ArraySegment<byte>(recvBuffer),
                            CancellationToken.None);
                        var receivedKbytes = result.Count / 1024D;
                        _allReceivedInKb += receivedKbytes;
                        var payload = Encoding.UTF8.GetString(recvBuffer, 0, result.Count);
                        dynamic dynamicObject = JObject.Parse(payload);
                        string messageType = dynamicObject.message_type;
                        var msg = dynamicObject.message_body;
                        switch (messageType.ToUpperInvariant())
                        {
                            case "TYPING":
                                OnTypingReceived?.Invoke(this, new StreamTypingEvent {MessageSize = receivedKbytes});
                                break;
                            case "VOTE":
                                var vote = VoteExtensions.ToVote(msg, WatchedForum.DisqusID);
                                OnVoteReceived?.Invoke(this, new StreamVoteEvent(vote, receivedKbytes));
                                break;
                            case "POST":
                                var comment = CommentExtensions.ToSavedComment(msg, WatchedForum.DisqusID);
                                OnCommentReceived?.Invoke(this,
                                    new StreamCommentEvent(comment, WatchedForum, Thread.ThreadId, receivedKbytes));
                                break;
                        }

                        _lastActivity = DateTime.Now;
                        _allMessages += 1;
                        if (result.MessageType == WebSocketMessageType.Close) break;
                    }
                    catch (Exception exception)
                    {
                        //Possibly JSON parse errors
                    }
            }
            catch (Exception e)
            {
                Console.WriteLine(e);
            }
        }
    }
}