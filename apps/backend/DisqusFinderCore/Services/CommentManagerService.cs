using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using F23.StringSimilarity;
using MongoDB.Bson;

namespace DisqusFinderCore.Services
{
    public class CommentManagerService : ICommentManagerService
    {
        private readonly IMongoDAO _mongoDao;
        private readonly IMediaHandlerService _mediaHandlerService;
        private readonly IFirebaseService _firebaseService;
        public CommentManagerService(IMongoDAO mongoDao, ILatestCommentCacheService latestCommentCacheService,
            IMediaHandlerService mediaHandlerService, IFirebaseService firebaseService)
        {
            _mongoDao = mongoDao;
            latestCommentCacheService.NewComments.Subscribe(OnNewCommentsReceived);
            _mediaHandlerService = mediaHandlerService;
            _firebaseService = firebaseService;
        }

        private async void OnNewCommentsReceived(CommentsAndForum commentsData)
        {
            Console.WriteLine(
                $"[CommentManagerService] Received {commentsData.Comments.Count} comments from comment buffer");
            var statTime = DateTime.Now;
            await _mediaHandlerService.ProcessMediaForComments(commentsData);
            var regorings = new List<Comment>();
            var fromWatchedUsers = new List<Comment>();
            var watchedUsers = _mongoDao.GetExistingWatchedUsers().ToArray();
            var watchRules = _mongoDao.GetWatchRules().ToArray();
            var ruleMatchesToSave = new List<CommentWithMatch>();

            var watchedUsersAllAccounts =
                watchedUsers.Select(x => _mongoDao.GetAllProfilesFor(x.EntityId)).SelectMany(x => x).Distinct()
                    .ToHashSet();

            foreach (var commentData in commentsData.Comments)
            {
                var disqusComment = commentData;
                _mongoDao.SaveComment(disqusComment);
                if (disqusComment.IsRegorable())
                {
                    regorings.Add(disqusComment);
                }

                if (disqusComment.IsAuthorOneOfThese(watchedUsersAllAccounts))
                {
                    fromWatchedUsers.Add(disqusComment);
                }

                foreach (var watchRule in watchRules)
                {
                    
                    if (disqusComment.MatchesRule(watchRule))
                    {
                        ruleMatchesToSave.Add(CommentWithMatch.FromSavedComment(disqusComment,
                            new MatchInformation
                            {
                                MatchType = MatchType.WATCH_RULE,
                                MatchId = watchRule.Id
                            }));
                    }
                }
            }

            PushStatistics(commentsData, statTime);

            foreach (var commentWithMatch in ruleMatchesToSave)
            {
                
                if (commentWithMatch.MatchInformation.MatchType == MatchType.WATCH_RULE)
                {
                    _mongoDao.PushForumStat(new StatisticsEntry(StatisticsType.WATCH_RULE,
                        commentWithMatch.MatchInformation.MatchId, commentWithMatch));
                }
            }

            foreach (var regoring in regorings) _mongoDao.SaveCommentToRegorings(regoring);
            foreach (var rm in ruleMatchesToSave) _mongoDao.SaveMatchedComment(rm);
            foreach (var su in fromWatchedUsers)
                _mongoDao.SaveMatchedComment(
                    CommentWithMatch.FromSavedComment(su, new MatchInformation {MatchType = MatchType.USER}));
            _firebaseService.NotifyRegoring(regorings);
            DetectAndSavePastes(commentsData);
        }

        private void PushStatistics(CommentsAndForum commentsAndForum, DateTime statTime)
        {
            foreach (var comment in commentsAndForum.Comments)
            {
                _mongoDao.PushForumStat(new StatisticsEntry(StatisticsType.OVERALL, ObjectId.Empty, comment));
            }
        }
       
        
        private void DetectAndSavePastes(CommentsAndForum commentsAndForum)
        {
            Console.WriteLine(
                $"[CommentManagerService] [{commentsAndForum.WatchedForum.Name}] Checking pastes with normalized Levenshtein");

            var ownComments = _mongoDao.GetOwnComments().ToList();
            var d = new NormalizedLevenshtein();
            var similarComments = new List<Tuple<Comment, ObjectId, double>>();
            Parallel.ForEach(ownComments, (ownComment, state) =>
            {
                foreach (var savedComment in commentsAndForum.Comments)
                {
                    if (OwnIds.REGOR_ID != savedComment.CommentBody.Author.UserId)
                    {
                        var distance = d.Similarity(savedComment.CommentBody.Message.Raw,
                            ownComment.CommentBody.Message.Raw);
                        if (distance > 0.8)
                            similarComments.Add(Tuple.Create(savedComment, ownComment.Id, distance));
                    }
                }
            });
            foreach (var similarity in similarComments)
            {
                var withSimilarity = new CommentWithPaste(similarity.Item1, similarity.Item2, similarity.Item3);
                _mongoDao.SaveCommentWithSimilarity(withSimilarity);
            }

            _firebaseService.NotifyPastes(similarComments.Select(x => x.Item1).ToList());
            Console.WriteLine(
                $"[CommentManagerService] [{commentsAndForum.WatchedForum.Name}] string similarity checking finished, similarities found: {similarComments.Count}");
        }
    }
}