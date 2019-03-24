using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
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
        public EssentialData GetEssentialData()
        {
            EssentialData essentialData = new EssentialData();
            essentialData.WatchedForums = _mongoDao.GetAllWatchedForums();
            return essentialData;
        }
    }
}