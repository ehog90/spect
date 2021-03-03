using System.Threading.Tasks;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class DisqusEnricher : IDisqusEnricher
    {
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusClient _disqusClient;
        private IDisqusEnricher _disqusEnricherImplementation;

        public DisqusEnricher(IMongoDao mongoDao, IDisqusClient disqusClient)
        {
            _mongoDao = mongoDao;
            _disqusClient = disqusClient;
        }

        public async Task<Comment> EnrichWithThread(DisqusComment disqusComment)
        {
            var commentToSave = disqusComment.ToSavedComment();
            commentToSave = await EnrichWithThread(commentToSave, disqusComment.ThreadId);
            return commentToSave;
        }

        public async Task<Comment> EnrichWithThread(Comment comment, string threadId)
        {
            var savedThread = await _mongoDao.GetThreadAsync(threadId);
            if (savedThread == null)
            {
                var threadInfoFromDisqus = await _disqusClient.GetThreadInfoFromDisqus(threadId);
                savedThread = threadInfoFromDisqus.ToSavedThread();
                savedThread.LastPush = comment.CommentBody.Time;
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