using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Threading.Tasks.Dataflow;
using F23.StringSimilarity;
using Microsoft.Extensions.Logging;
using MongoDB.Bson;
using SpectBackend.Constants;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class CommentManagerService : ICommentManagerService
    {
        private static readonly int MAX_OWN_COMMENTS = 3000;
        private static readonly TimeSpan FLAGBOTTED_USERS_RECHECK_INTERVAL = TimeSpan.FromMinutes(10);
        private readonly IFirebaseService _firebaseService;
        private readonly IMediaHandlerService _mediaHandlerService;
        private readonly IMongoDao _mongoDao;
        private readonly List<Comment> _latestOwnComments;
        private readonly IDisqusClient _disqusClient;
        private readonly ILogger<CommentManagerService> _logger;
        private List<string> _flagbottedUsers = new List<string>();
        private List<DisqusCredential> _robots = new List<DisqusCredential>();


        public CommentManagerService(IMongoDao mongoDao, IMediaHandlerService mediaHandlerService,
            IFirebaseService firebaseService,
            IDisqusClient disqusClient, ILogger<CommentManagerService> logger)
        {
            _mongoDao = mongoDao;
            _mediaHandlerService = mediaHandlerService;
            _firebaseService = firebaseService;
            _disqusClient = disqusClient;
            _latestOwnComments = _mongoDao.GetOwnComments(CancellationToken.None);
            _logger = logger;
            var flagbotsTimer = Observable.Interval(FLAGBOTTED_USERS_RECHECK_INTERVAL).StartWith(-1L);
            flagbotsTimer.Subscribe(RecheckFlagbottedUsers);
        }

        private async void RecheckFlagbottedUsers(long _)
        {
            _logger.LogInformation("Loading robot and flagbot data");
            _flagbottedUsers = (await _mongoDao.GetFlagbottedUsersAsync(CancellationToken.None)).Select(x => x.UserId)
                .ToList();
            _robots = await _mongoDao.GetAllRobotsAsync(CancellationToken.None);
            _logger.LogInformation("Robot and flagbot data loaded.");
        }

        public async Task PushNewComment(Comment comment)
        {
            var logMessage =
                $"[{comment.ForumId}] New comment received by {comment.CommentBody.Author.DisplayName}";
            _logger.LogInformation(logMessage);
            await _mediaHandlerService.ProcessMediaForComment(comment);
            var regorings = new List<Comment>();
            var watchRules = await _mongoDao.GetWatchRulesAsync(CancellationToken.None);
            var ruleMatchesToSave = new List<CommentWithMatch>();
            var disqusComment = comment;
            await _mongoDao.SaveCommentAsync(disqusComment);
            await _mongoDao.UpdateThreadLastPushAsync(comment.ThreadBody.ThreadId,
                comment.CommentBody.Time);
            if (disqusComment.IsRegorable()) regorings.Add(disqusComment);
            if (disqusComment.IsMine() && disqusComment.IsEligibleToCheckPastes())
            {
                if (_latestOwnComments.Count >= MAX_OWN_COMMENTS) _latestOwnComments.RemoveAt(MAX_OWN_COMMENTS - 1);
                _latestOwnComments.Insert(0, disqusComment);
            }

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
            foreach (var watchRule in watchRules)
                if (disqusComment.MatchesRule(watchRule))
                    ruleMatchesToSave.Add(CommentWithMatch.FromSavedComment(disqusComment,
                        new MatchInformation
                        {
                            MatchType = MatchType.WATCH_RULE,
                            MatchId = watchRule.Id
                        }));

            await PushStatistics(comment);
            var matchesBlock = new ActionBlock<CommentWithMatch>(async commentWithMatch =>
            {
                if (commentWithMatch.MatchInformation.MatchType == MatchType.WATCH_RULE)
                    await _mongoDao.PushForumStatAsync(new StatisticsEntry(StatisticsType.WATCH_RULE,
                        commentWithMatch.MatchInformation.MatchId, commentWithMatch));
            });
            await matchesBlock.PostAllAndWait(ruleMatchesToSave);
            var regoringsBlock = new ActionBlock<Comment>(async regoring =>
            {
                await _mongoDao.SaveCommentToRegoringsAsync(regoring);
            });
            await regoringsBlock.PostAllAndWait(regorings);
            var ruleMatchesBlock = new ActionBlock<CommentWithMatch>(async rm =>
            {
                await _mongoDao.SaveMatchedCommentAsync(rm);
            });
            await ruleMatchesBlock.PostAllAndWait(ruleMatchesToSave);
            await _firebaseService.NotifyAsync(regorings, "r");
        }

        private async Task PushStatistics(Comment comment)
        {
            await _mongoDao.PushForumStatAsync(new StatisticsEntry(StatisticsType.OVERALL, ObjectId.Empty,
                comment));
        }
        
    }
}