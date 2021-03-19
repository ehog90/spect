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
    public sealed class OperativeBody
    {
        
        public int GetCovidCases(int target, int spread)
        {
            Random r = new Random(DateTime.Now.Millisecond);
            int randomDev = r.Next(0, spread);
            return  (r.Next(0, 100) % 2) switch
            {
                0 => target + randomDev,
                _ => target - randomDev
            };
        }
    }
    public class CommentManagerService : ICommentManagerService
    {
        private static readonly int MAX_OWN_COMMENTS = 3000;
        private static readonly TimeSpan FLAGBOTTED_USERS_RECHECK_INTERVAL = TimeSpan.FromMinutes(10);
        private readonly IFirebaseService _firebaseService;
        private readonly IMediaHandlerService _mediaHandlerService;
        private readonly IMongoDao _mongoDao;
        private readonly IPreferenceService _preferenceService;
        private readonly List<Comment> _latestOwnComments;
        private readonly IDisqusClient _disqusClient;
        private readonly ILogger<CommentManagerService> _logger;
        private List<string> _flagbottedUsers = new List<string>();
        private List<DisqusCredential> _robots = new List<DisqusCredential>();


        public CommentManagerService(IMongoDao mongoDao, IMediaHandlerService mediaHandlerService,
            IFirebaseService firebaseService, IPreferenceService preferenceService,
            IDisqusClient disqusClient, ILogger<CommentManagerService> logger)
        {
            _mongoDao = mongoDao;
            _mediaHandlerService = mediaHandlerService;
            _firebaseService = firebaseService;
            _preferenceService = preferenceService;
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
            DetectAndSavePastes(comment);
        }

        private async Task PushStatistics(Comment comment)
        {
            await _mongoDao.PushForumStatAsync(new StatisticsEntry(StatisticsType.OVERALL, ObjectId.Empty,
                comment));
        }


        private async void DetectAndSavePastes(Comment comment)
        {
            var pasteCheckingEnabled =
                _preferenceService.GetPreference(SpectPreference.PreferenceType.PASTE_LOOKUP)?.Value == "TRUE";

            if (!pasteCheckingEnabled)
            {
                return;
            }

            var d = new NormalizedLevenshtein();
            var similarComments = new List<Tuple<Comment, ObjectId, double>>();
            var levenshteinBlock = new ActionBlock<Comment>(ownComment =>
            {
                if (OwnIds.REGOR_ID != comment.CommentBody.Author.UserId)
                {
                    var distance = d.Similarity(comment.CommentBody.Message.Raw,
                        ownComment.CommentBody.Message.Raw);
                    if (distance > 0.8)
                        similarComments.Add(Tuple.Create(comment, ownComment.Id, distance));
                }
            }, new ExecutionDataflowBlockOptions {MaxDegreeOfParallelism = 2});
            await levenshteinBlock.PostAllAndWait(_latestOwnComments);
            foreach (var similarity in similarComments)
            {
                var withSimilarity = new CommentWithPaste(similarity.Item1, similarity.Item2, similarity.Item3);
                await _mongoDao.SaveCommentWithSimilarityAsync(withSimilarity);
            }

            await _firebaseService.NotifyAsync(similarComments.Select(x => x.Item1).ToList(), "p");
        }
    }
}