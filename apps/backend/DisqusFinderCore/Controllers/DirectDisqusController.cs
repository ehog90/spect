using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/direct-disqus")]
    public class DirectDisqusController : Controller
    {
        private readonly IDisqusFetcher _disqusFetcher;

        public DirectDisqusController(IDisqusFetcher disqusFetcher)
        {
            _disqusFetcher = disqusFetcher;
        }

        [HttpGet("forum-users/{forumId}")]
        public async Task<List<DisqusUserWithPercentile>> GetForumUsers([FromRoute] string forumId)
        {
            return (await _disqusFetcher.GetAllUsersFromForum(forumId)).CalculatePercentile();
        }

        [HttpGet("ban-top-percentile-from-nl/{forumId}")]
        public async Task<List<DisqusUserWithPercentile>> BanTopPercentileFromForum([FromRoute] string forumId,
            [FromQuery] int topPercentile = 60)
        {
            var users = (await _disqusFetcher.GetAllUsersFromForum(forumId)).CalculatePercentile()
                .Where(u => u.Percentile > 100 - topPercentile).ToList();
            foreach (var disqusUserWithPercentile in users)
            {
                await _disqusFetcher.BanFromNemzethyLopotok(disqusUserWithPercentile, forumId);
            }

            return users;
        }
    }
}