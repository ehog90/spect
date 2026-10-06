using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using MongoDB.Bson;
using SpectBackend.Constants;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class CommentManagerService : ICommentManagerService, IDisposable
    {
        private static readonly int MAX_OWN_COMMENTS = 3000;
        private static readonly TimeSpan FLAGBOTTED_USERS_RECHECK_INTERVAL = TimeSpan.FromMinutes(10);
        private readonly IFirebaseService _firebaseService;
        private readonly IMediaHandlerService _mediaHandlerService;
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusClient _disqusClient;
        private readonly IKafkaMessagingService _kafkaMessagingService;
        private readonly ILogger<CommentManagerService> _logger;
        private List<string> _flagbottedUsers = new();
        private List<DisqusCredential> _robots = new();
        private readonly IDisposable _flagbotsSubscription;

        public CommentManagerService(IMongoDao mongoDao, IMediaHandlerService mediaHandlerService,
            IFirebaseService firebaseService,
            IDisqusClient disqusClient, IKafkaMessagingService kafkaMessagingService,
            ILogger<CommentManagerService> logger)
        {
            _mongoDao = mongoDao;
            _mediaHandlerService = mediaHandlerService;
            _firebaseService = firebaseService;
            _disqusClient = disqusClient;
            _kafkaMessagingService = kafkaMessagingService;
            _logger = logger;
            var flagbotsTimer = Observable.Interval(FLAGBOTTED_USERS_RECHECK_INTERVAL).StartWith(-1L);
            _flagbotsSubscription = flagbotsTimer
                .Select(_ => Observable.FromAsync(RecheckFlagbottedUsersAsync))
                .Concat()
                .Subscribe(_ => { }, exception => _logger.LogError(exception, "⚠️ Flagbot refresh failed"));
        }

        private async Task RecheckFlagbottedUsersAsync(CancellationToken cancellationToken)
        {
            _logger.LogInformation("🤖 Loading robot and flagbot data");
            _flagbottedUsers = (await _mongoDao.GetFlagbottedUsersAsync(cancellationToken)).Select(x => x.UserId)
                .ToList();
            _robots = await _mongoDao.GetAllRobotsAsync(cancellationToken);
            _logger.LogInformation("✅ Robot and flagbot data loaded.");
        }

        public async Task PushNewComment(Comment comment)
        {
            var commentText = comment.CommentBody.Message.Raw?.Replace("\r", " ").Replace("\n", " ") ??
                              string.Empty;
            _logger.LogInformation("💬 [{ForumId}] New comment received by {DisplayName}: {CommentText}",
                comment.ForumId, comment.CommentBody.Author.DisplayName, commentText);
            await _mediaHandlerService.RequestConversionAsync(comment);
            var disqusComment = comment;
            await _mongoDao.SaveCommentAsync(disqusComment);
            await _mongoDao.UpdateThreadLastPushAsync(comment.ThreadBody.ThreadId,
                comment.CommentBody.Time);
            var isRegorable = disqusComment.IsRegorable();
            if (disqusComment.IsAuthorOf(_flagbottedUsers))
            {
                foreach (var robot in _robots)
                {
                    await _disqusClient.ReportComment(disqusComment, robot);
                }
            }
            if (disqusComment.ContainsVerticallyAndUpperCase("ész"))
            {
                await _disqusClient.VoteComment(disqusComment, VoteDirection.UP, BuiltInUsers.REGOR);
            }
            await PushStatistics(comment);
            if (isRegorable)
            {
                await _mongoDao.SaveCommentToRegoringsAsync(disqusComment);
                await _kafkaMessagingService.PublishAsync("regorings", disqusComment);
                await _firebaseService.NotifyAsync(disqusComment, "r");
            }
        }

        public void Dispose()
        {
            _flagbotsSubscription.Dispose();
        }

        private async Task PushStatistics(Comment comment)
        {
            await _mongoDao.PushForumStatAsync(new StatisticsEntry(StatisticsType.OVERALL, ObjectId.Empty,
                comment));
        }
        
    }
}
