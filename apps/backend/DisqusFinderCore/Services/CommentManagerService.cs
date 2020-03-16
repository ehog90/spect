using System;
using System.Collections.Generic;
using System.Linq;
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
        private static readonly string PASTE_LOOKUP_PREF = "PASTE_LOOKUP";
        private readonly IFirebaseService _firebaseService;
        private readonly IMediaHandlerService _mediaHandlerService;
        private readonly IMongoDao _mongoDao;
        private readonly IUserService _userService;
        private readonly IPreferenceService _preferenceService;
        private readonly List<Comment> _latestOwnComments;
        

        public CommentManagerService(IMongoDao mongoDao, IMediaHandlerService mediaHandlerService,
            IFirebaseService firebaseService, IUserService userService, IPreferenceService preferenceService)
        {
            _mongoDao = mongoDao;
            _mediaHandlerService = mediaHandlerService;
            _firebaseService = firebaseService;
            _userService = userService;
            _preferenceService = preferenceService;
            _latestOwnComments = mongoDao.GetOwnComments().ToList();
        }


        public async Task PushNewComments(CommentsAndForum commentsData)
        {
            Console.WriteLine(
                $"[CommentManagerService] Received {commentsData.Comments.Count} comments from comment buffer");
            var statTime = DateTime.Now;
            await _mediaHandlerService.ProcessMediaForComments(commentsData);
            var regorings = new List<Comment>();
            var fromWatchedUsers = new List<Comment>();
            var allWatchedProfiles = _userService.WatchedUsers;
            Console.WriteLine(
                $"[CommentManagerService] All watched users {allWatchedProfiles.Count}");
            var watchRules = await _mongoDao.GetWatchRulesAsync();
            var ruleMatchesToSave = new List<CommentWithMatch>();
            foreach (var commentData in commentsData.Comments)
            {
                var disqusComment = commentData;
                _mongoDao.SaveComment(disqusComment);
                if (disqusComment.IsRegorable()) regorings.Add(disqusComment);

                if (disqusComment.IsAuthorOneOfThese(allWatchedProfiles)) fromWatchedUsers.Add(disqusComment);

                if (disqusComment.IsMine() && disqusComment.IsEligibleToCheckPastes())
                {
                    if (_latestOwnComments.Count >= MAX_OWN_COMMENTS) _latestOwnComments.RemoveAt(MAX_OWN_COMMENTS - 1);

                    _latestOwnComments.Insert(0, disqusComment);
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

            PushStatistics(commentsData, statTime);
            await _userService.PushNewComments(commentsData);

            foreach (var commentWithMatch in ruleMatchesToSave)
                if (commentWithMatch.MatchInformation.MatchType == MatchType.WATCH_RULE)
                    _mongoDao.PushForumStat(new StatisticsEntry(StatisticsType.WATCH_RULE,
                        commentWithMatch.MatchInformation.MatchId, commentWithMatch));

            foreach (var regoring in regorings) _mongoDao.SaveCommentToRegorings(regoring);
            foreach (var rm in ruleMatchesToSave) _mongoDao.SaveMatchedComment(rm);
            foreach (var su in fromWatchedUsers)
                _mongoDao.SaveMatchedComment(
                    CommentWithMatch.FromSavedComment(su, new MatchInformation {MatchType = MatchType.USER}));
            _firebaseService.Notify(regorings, "r");
            DetectAndSavePastes(commentsData);
        }

        private void PushStatistics(CommentsAndForum commentsAndForum, DateTime statTime)
        {
            foreach (var comment in commentsAndForum.Comments)
                _mongoDao.PushForumStat(new StatisticsEntry(StatisticsType.OVERALL, ObjectId.Empty, comment));
        }


        private async void DetectAndSavePastes(CommentsAndForum commentsAndForum)
        {
            var pasteCheckingEnabled = _preferenceService.GetPreference(PASTE_LOOKUP_PREF)?.Value == "TRUE";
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
            }, new ExecutionDataflowBlockOptions{MaxDegreeOfParallelism = 2});
            await  levenshteinBlock.PostAllAndWait(_latestOwnComments);
            foreach (var similarity in similarComments)
            {
                var withSimilarity = new CommentWithPaste(similarity.Item1, similarity.Item2, similarity.Item3);
                _mongoDao.SaveCommentWithSimilarity(withSimilarity);
            }

            _firebaseService.Notify(similarComments.Select(x => x.Item1).ToList(), "p");
            Console.WriteLine(
                $"[CommentManagerService] [{commentsAndForum.WatchedForum.Name}] string similarity checking finished, similarities found: {similarComments.Count}");
        }
    }
}