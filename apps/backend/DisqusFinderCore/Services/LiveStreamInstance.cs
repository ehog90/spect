using System;
using System.Net.WebSockets;
using System.Reactive.Subjects;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Stream;
using Microsoft.CodeAnalysis.CSharp.Syntax;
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
        private static readonly TimeSpan TIMEOUT = TimeSpan.FromHours(1);
        private int _allMessages;
        private double _allReceivedInKb;
        private DateTime _lastActivity = DateTime.Now;
        private ClientWebSocket _webSocketConnection;
        public Subject<string> TypingEvents;

        public LiveStreamInstance(string threadId, string forumId)
        {
            ThreadId = threadId;
            ForumId = forumId;
            TypingEvents = new Subject<string>();
            SetUpConnection();
        }

        public bool IsConnectionAlive =>
            _webSocketConnection?.State == WebSocketState.Open ||
            _webSocketConnection?.State == WebSocketState.CloseSent;

        public bool Timeouted => !IsConnectionAlive || DateTime.Now.Subtract(TIMEOUT) > _lastActivity;
        public string ThreadId { get; }

        public string ForumId { get; }

        public LiveStreamStatistics Statistics => new LiveStreamStatistics
        {
            ForumId = ForumId,
            ThreadId = ThreadId,
            AllMessages = _allMessages,
            LastActivity = _lastActivity,
            AllReceivedInKb = _allReceivedInKb
        };

        public event EventHandler<StreamPost> OnPostReceived;
        public event EventHandler<StreamVote> OnVoteReceived;
        public event EventHandler<StreamTyping> OnTypingReceived;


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

        public async void Connect()
        {
            try
            {
                await _webSocketConnection.ConnectAsync(
                    new Uri($"ws://realtime.services.disqus.com/ws/2/thread/{ThreadId}?"), CancellationToken.None);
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

        public async Task Terminate()
        {
            try
            {
                await _webSocketConnection.CloseAsync(WebSocketCloseStatus.NormalClosure, string.Empty,
                    CancellationToken.None);
            }
            catch (Exception e)
            {
                Console.WriteLine(e);
            }
        }

        private async void ReceiveData()
        {
            try
            {
                var recvBuffer = new byte[500 * 1024];
                while (IsConnectionAlive)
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
                            TypingEvents.OnNext("test");
                            OnTypingReceived?.Invoke(this, new StreamTyping {MessageSize = receivedKbytes});
                            break;
                        case "VOTE":
                            OnVoteReceived?.Invoke(this, new StreamVote {MessageSize = receivedKbytes});
                            break;
                        case "POST":
                            OnPostReceived?.Invoke(this, new StreamPost {MessageSize = receivedKbytes});
                            break;
                    }

                    _lastActivity = DateTime.Now;
                    _allMessages += 1;
                    if (result.MessageType == WebSocketMessageType.Close) break;
                }
            }
            catch (Exception e)
            {
                Console.WriteLine(e);
            }
        }
    }
}