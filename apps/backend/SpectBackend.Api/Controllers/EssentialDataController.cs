using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/essential")]
    public class EssentialDataController : Controller
    {
        private IMongoDao _mongoDao;

        public EssentialDataController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


        [HttpGet("all")]
        public async Task<EssentialData> GetEssentialData(CancellationToken cancellationToken)
        {
            EssentialData essentialData = new EssentialData();
            essentialData.WatchedForums = await _mongoDao.GetAllWatchedForumsAsync(cancellationToken);
            return essentialData;
        }
    }
}