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