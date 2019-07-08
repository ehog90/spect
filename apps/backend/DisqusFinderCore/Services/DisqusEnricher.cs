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

        public async Task<Comment> EnrichWithThread(DisqusComment disqusComment)
        {
            var commentToSave = disqusComment.ToSavedComment();
            commentToSave = await EnrichWithThread(commentToSave, disqusComment.ThreadId);
            return commentToSave;
        }

        public async Task<Comment> EnrichWithThread(Comment comment, string threadId)
        {
            var savedThreadBody =
                _latestCommentCacheService.LatestThreads.ContainsKey(threadId)
                    ? _latestCommentCacheService.LatestThreads[threadId]?.Item1
                    : _mongoDao.GetCommentsByThreadId(threadId)?.ThreadBody;
            ThreadBody threadBody;
            if (savedThreadBody == null)
            {
                var threadInfoFromDisqus = await _disqusFetcher.GetThreadInfoFromDisqus(threadId);
                threadBody = threadInfoFromDisqus.ToSavedThreadBody();
            }
            else
            {
                threadBody = savedThreadBody;
            }

            comment.ThreadBody = threadBody;
            return comment;
        }
        
    }
}