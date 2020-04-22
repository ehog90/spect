
using System.Collections.Generic;
using System.Threading;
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
        public async Task<List<WatchRule>> GetWatchRules(CancellationToken cancellationToken)
        {
            return await _mongoDao.GetWatchRulesAsync(cancellationToken);
        }


        [HttpPost("")]
        public async Task AddOrModifyWatchRule(CancellationToken cancellationToken, [FromBody] WatchRule watchRule)
        {
            await _mongoDao.AddOrReplaceWatchRuleAsync(cancellationToken, watchRule);
        }

        [HttpDelete("")]
        public async Task RemoveWatchRule(CancellationToken cancellationToken, [FromQuery] string slug)
        {
            await _mongoDao.RemoveWatchRuleAsync(cancellationToken, slug);
        }
    }
}