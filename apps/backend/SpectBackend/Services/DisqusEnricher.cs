using System.Threading.Tasks;
using SpectBackend.Entities.Mongo;
using SpectBackend.Exceptions;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class DisqusEnricher : IDisqusEnricher
    {
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusClient _disqusClient;
        private readonly IDisqusExtractorService _disqusExtractorService;

        public DisqusEnricher(IMongoDao mongoDao, IDisqusClient disqusClient,
            IDisqusExtractorService disqusExtractorService)
        {
            _mongoDao = mongoDao;
            _disqusClient = disqusClient;
            _disqusExtractorService = disqusExtractorService;
        }

        public async Task EnrichWithThreadAsync(Comment comment)
        {
            var threadId = comment?.ThreadBody?.ThreadId;
            if (threadId == null)
            {
                throw new NoThreadIdException(comment);
            }
            await EnrichWithThread(comment, comment?.ThreadBody?.ThreadId);
        }

        private async Task EnrichWithThread(Comment comment, string threadId)
        {
            var savedThread = await _mongoDao.GetThreadTtlAsync(threadId);
            if (savedThread == null)
            {
                var threadInfoFromDisqus = await _disqusClient.GetThreadInfoFromDisqus(threadId);
                if (threadInfoFromDisqus == null)
                {
                    throw new NoThreadInfoException(comment, threadId);
                }
                var extractedData = await _disqusExtractorService.ExtractThreadDataAsync(threadInfoFromDisqus.Link);
                savedThread = threadInfoFromDisqus.ToSavedThread();
                savedThread.LastPush = comment.CommentBody.Time;
                savedThread.Message = extractedData?.Description;
                await _mongoDao.SaveThreadAsync(savedThread);
            }
            comment.ThreadBody = savedThread.ToSavedThreadBody();
        }
    }
}