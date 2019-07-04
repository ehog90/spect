using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using RestSharp;

namespace DisqusFinderCore.Services
{
    public class DisqusEnricher : IDisqusEnricher
    {
        private readonly ILatestCommentCacheService _latestCommentCacheService;
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusFetcher _disqusFetcher;
        private IDisqusEnricher _disqusEnricherImplementation;

        public DisqusEnricher(IMongoDao mongoDao, ILatestCommentCacheService latestCommentCacheService,
            ILoggingService loggingService, IDisqusFetcher disqusFetcher)
        {
            _mongoDao = mongoDao;
            _latestCommentCacheService = latestCommentCacheService;
            _disqusFetcher = disqusFetcher;
        }

        public async Task<Comment> GetCommentForSave(DisqusComment disqusComment)
        {

            var savedThreadBody =
                _latestCommentCacheService.LatestThreads.ContainsKey(disqusComment.ThreadId)
                    ? _latestCommentCacheService.LatestThreads[disqusComment.ThreadId].Item1
                    : _mongoDao.GetCommentsByThreadId(disqusComment.ThreadId)?.ThreadBody;
            ThreadBody threadBody;
            if (savedThreadBody == null)
            {
                var threadInfoFromDisqus = await _disqusFetcher.GetThreadInfoFromDisqus(disqusComment.ThreadId);
                threadBody = threadInfoFromDisqus?.ToSavedThreadBody();
            }
            else
            {
                threadBody = savedThreadBody;
            }

            var commentToSave = disqusComment.ToSavedComment(threadBody);
            return commentToSave;
        }

        public async Task<Comment> GetCommentForSave(Comment comment)
        {
            var savedThreadBody =
                _latestCommentCacheService.LatestThreads[comment.ThreadBody.ThreadId];
            ThreadBody threadBody;
            if (savedThreadBody == null)
            {
                var threadInfoFromDisqus = await _disqusFetcher.GetThreadInfoFromDisqus(comment.ThreadBody.ThreadId);
                threadBody = threadInfoFromDisqus.ToSavedThreadBody();
            }
            else
            {
                threadBody = savedThreadBody.Item1;
            }

            comment.ThreadBody = threadBody;
            return comment;
        }
    }
}