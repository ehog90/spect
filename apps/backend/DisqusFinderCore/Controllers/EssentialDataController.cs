using System.Threading.Tasks;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/essential")]
    public class EssentialDataController : Controller
    {
        private IMongoDao _mongoDao;
        private IUserNameCache _userNameCache;

        public EssentialDataController(IMongoDao mongoDao, IUserNameCache userNameCache)
        {
            _mongoDao = mongoDao;
            _userNameCache = userNameCache;
        }


        [HttpGet("all")]
        public async Task<EssentialData> GetEssentialData()
        {
            EssentialData essentialData = new EssentialData();
            essentialData.WatchedForums = await _mongoDao.GetAllWatchedForumsAsync();
            essentialData.UserNameCacheUpdating = _userNameCache.Updating;
            return essentialData;
        }
    }
}