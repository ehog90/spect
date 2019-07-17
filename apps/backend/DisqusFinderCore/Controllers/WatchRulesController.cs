using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/watch-rules")]
    public class WatchRulesController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public WatchRulesController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }


        [HttpGet("")]
        public async Task<List<WatchRule>> GetWatchRules([FromQuery] int limit = 100)
        {
            return await _mongoDao.GetWatchRulesAsync();
        }


        [HttpPost("")]
        public void AddOrModifyWatchRule([FromBody] WatchRule watchRule)
        {
            _mongoDao.AddOrReplaceWatchRule(watchRule);
        }

        [HttpDelete("")]
        public void RemoveWatchRule([FromQuery] string slug)
        {
            _mongoDao.RemoveWatchRule(slug);
        }
    }
}