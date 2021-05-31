using System.Threading.Tasks;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class DisqusEnricher : IDisqusEnricher
    {
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusClient _disqusClient;
        private readonly IDisqusExtractorService _disqusExtractorService;
        private IDisqusEnricher _disqusEnricherImplementation;

        public DisqusEnricher(IMongoDao mongoDao, IDisqusClient disqusClient,
            IDisqusExtractorService disqusExtractorService)
        {
            _mongoDao = mongoDao;
            _disqusClient = disqusClient;
            _disqusExtractorService = disqusExtractorService;
        }

        public async Task<Comment> EnrichWithThreadAsync(Comment comment)
        {
            comment = await EnrichWithThread(comment, comment.ThreadBody.ThreadId);
            return comment;
        }

        private async Task<Comment> EnrichWithThread(Comment comment, string threadId)
        {
            var savedThread = await _mongoDao.GetThreadAsync(threadId);
            if (savedThread == null)
            {
                var threadInfoFromDisqus = await _disqusClient.GetThreadInfoFromDisqus(threadId);
                var extractedData = await _disqusExtractorService.ExtractThreadDataAsync(threadInfoFromDisqus?.Link);
                savedThread = threadInfoFromDisqus.ToSavedThread();
                savedThread.LastPush = comment.CommentBody.Time;
                savedThread.Message = extractedData?.Description;
                await _mongoDao.SaveThreadAsync(savedThread);
            }
            else
            {
                // await _mongoDao.UpdateThreadLastPushAsync(threadId, comment.CommentBody.Time);
            }

            comment.ThreadBody = savedThread.ToSavedThreadBody();
            return comment;
        }
    }
}