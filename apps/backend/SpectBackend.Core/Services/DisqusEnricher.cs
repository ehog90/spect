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

        public DisqusEnricher(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        public async Task UpdateThreadData(DisqusThread disqusThread)
        {
            var alreadySavedThread = await _mongoDao.GetThreadTtlAsync(disqusThread.Id); 
            if (alreadySavedThread == null)
            {
                var savedThread = disqusThread.ToSavedThread();
                await _mongoDao.SaveThreadAsync(savedThread);
            }
        }
        
    }
}