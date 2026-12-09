using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Provides bootstrap data required by the client on startup.</summary>
    [Route("/api/essential")]
    public class EssentialDataController : Controller
    {
        private IMongoDao _mongoDao;

        public EssentialDataController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


        /// <summary>Returns all essential data needed to initialise the application, including the list of watched forums.</summary>
        [HttpGet("all")]
        public async Task<EssentialData> GetEssentialData(CancellationToken cancellationToken)
        {
            EssentialData essentialData = new EssentialData();
            essentialData.WatchedForums = await _mongoDao.GetAllWatchedForumsAsync(cancellationToken);
            return essentialData;
        }
    }
}