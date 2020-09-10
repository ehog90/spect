using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Threading.Tasks.Dataflow;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using F23.StringSimilarity;
using MongoDB.Bson;

namespace DisqusFinderCore.Services
{
    public class CommentManagerService : ICommentManagerService
    {
        private static readonly int MAX_OWN_COMMENTS = 3000;
        private readonly IFirebaseService _firebaseService;
        private readonly IMediaHandlerService _mediaHandlerService;
        private readonly IMongoDao _mongoDao;
        private readonly IUserService _userService;
        private readonly IPreferenceService _preferenceService;
        private readonly List<Comment> _latestOwnComments;
        private readonly IDisqusClient _disqusClient;


        public CommentManagerService(IMongoDao mongoDao, IMediaHandlerService mediaHandlerService,
            IFirebaseService firebaseService, IUserService userService, IPreferenceService preferenceService,
            IDisqusClient disqusClient)
        {
            _mongoDao = mongoDao;
            _mediaHandlerService = mediaHandlerService;
            _firebaseService = firebaseService;
            _userService = userService;
            _preferenceService = preferenceService;
            _disqusClient = disqusClient;
            _latestOwnComments = _mongoDao.GetOwnComments(CancellationToken.None);
        }


        public async Task PushNewComments(CommentsAndForum commentsData)
        {
            Console.WriteLine(
                $"[CommentManagerService] Received {commentsData.Comments.Count} comments from comment buffer");
            var statTime = DateTime.Now;
            await _mediaHandlerService.ProcessMediaForComments(commentsData);
            var regorings = new List<Comment>();
            var watchRules = await _mongoDao.GetWatchRulesAsync(CancellationToken.None);
            var ruleMatchesToSave = new List<CommentWithMatch>();
            foreach (var commentData in commentsData.Comments)
            {
                var disqusComment = commentData;
                await _mongoDao.SaveCommentAsync(disqusComment);
                await _mongoDao.UpdateThreadLastPushAsync(commentData.ThreadBody.ThreadId,
                    commentData.CommentBody.Time);
                if (disqusComment.IsRegorable()) regorings.Add(disqusComment);
                if (disqusComment.IsMine() && disqusComment.IsEligibleToCheckPastes())
                {
                    if (_latestOwnComments.Count >= MAX_OWN_COMMENTS) _latestOwnComments.RemoveAt(MAX_OWN_COMMENTS - 1);

                    _latestOwnComments.Insert(0, disqusComment);
                }

                if (disqusComment.IsAuthorOf("348112727"))
                {
                    var slug = disqusComment.CommentBody.Message.Raw.ToSlug();
                    await _disqusClient.VoteComment(disqusComment);
                    if (
                        disqusComment.IsRegorable() ||
                        slug.Contains("koszos-kezu") ||
                        slug.Contains("koszos-kormu") ||
                        slug.Contains("koromkefe") ||
                        slug.Contains("kormei") ||
                        slug.Contains("tudjukki"))
                    {
                        await _disqusClient.ReplyToComment(disqusComment.CommentBody.DisqusId,
                            disqusComment.ThreadBody.ThreadId,
                            $"Jinkském. \n\nSzeretnélek tájékoztatni, hogy a segged állapota: fáj. \n\nKérlek, gondoskodj a megfelelő óvintézkedésekről, és szerezz be elég popikrémet. \n\nA Tájékoztatás időpontja: {DateTime.Now}");
                    }
                }

                if (disqusComment.IsContainsVerticallyAndUpperCase("ész"))
                {
                    await _disqusClient.VoteComment(disqusComment);
                }

                foreach (var watchRule in watchRules)
                    if (disqusComment.MatchesRule(watchRule))
                        ruleMatchesToSave.Add(CommentWithMatch.FromSavedComment(disqusComment,
                            new MatchInformation
                            {
                                MatchType = MatchType.WATCH_RULE,
                                MatchId = watchRule.Id
                            }));
            }

            await PushStatistics(commentsData, statTime);
            await _userService.PushNewComments(commentsData);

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
            DetectAndSavePastes(commentsData);
        }

        private async Task PushStatistics(CommentsAndForum commentsAndForum, DateTime statTime)
        {
            foreach (var comment in commentsAndForum.Comments)
                await _mongoDao.PushForumStatAsync(new StatisticsEntry(StatisticsType.OVERALL, ObjectId.Empty,
                    comment));
        }


        private async void DetectAndSavePastes(CommentsAndForum commentsAndForum)
        {
            var pasteCheckingEnabled =
                _preferenceService.GetPreference(SpectPreference.PreferenceType.PASTE_LOOKUP)?.Value == "TRUE";
            if (!pasteCheckingEnabled)
            {
                Console.WriteLine(
                    $"[CommentManagerService] [{commentsAndForum.WatchedForum.Name}] Paste checking disabled");
                return;
            }

            Console.WriteLine(
                $"[CommentManagerService] [{commentsAndForum.WatchedForum.Name}] Checking pastes with normalized Levenshtein");

            var d = new NormalizedLevenshtein();
            var similarComments = new List<Tuple<Comment, ObjectId, double>>();
            var levenshteinBlock = new ActionBlock<Comment>(ownComment =>
            {
                foreach (var savedComment in commentsAndForum.Comments)
                    if (OwnIds.REGOR_ID != savedComment.CommentBody.Author.UserId)
                    {
                        var distance = d.Similarity(savedComment.CommentBody.Message.Raw,
                            ownComment.CommentBody.Message.Raw);
                        if (distance > 0.8)
                            similarComments.Add(Tuple.Create(savedComment, ownComment.Id, distance));
                    }
            }, new ExecutionDataflowBlockOptions {MaxDegreeOfParallelism = 2});
            await levenshteinBlock.PostAllAndWait(_latestOwnComments);
            foreach (var similarity in similarComments)
            {
                var withSimilarity = new CommentWithPaste(similarity.Item1, similarity.Item2, similarity.Item3);
                await _mongoDao.SaveCommentWithSimilarityAsync(withSimilarity);
            }

            await _firebaseService.NotifyAsync(similarComments.Select(x => x.Item1).ToList(), "p");
            Console.WriteLine(
                $"[CommentManagerService] [{commentsAndForum.WatchedForum.Name}] string similarity checking finished, similarities found: {similarComments.Count}");
        }
    }
}