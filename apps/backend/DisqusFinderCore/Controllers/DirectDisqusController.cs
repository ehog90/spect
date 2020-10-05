using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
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
        private readonly IDisqusClient _disqusClient;

        public DirectDisqusController(IDisqusClient disqusClient)
        {
            _disqusClient = disqusClient;
        }

        [HttpGet("forum-users/{forumId}")]
        public async Task<List<DisqusUserWithPercentile>> GetForumUsers([FromRoute] string forumId)
        {
            return (await _disqusClient.GetAllUsersFromForum(forumId)).CalculatePercentile();
        }

        [HttpGet("forum-ban-and-block/add/{forumId}")]
        public async Task<List<DisqusUserWithPercentile>> BanTopPercentileFromForumAndBlock(
            [FromRoute] string forumId,
            [FromQuery] int topPercentile = 60)
        {
            var users = (await _disqusClient.GetAllUsersFromForum(forumId)).CalculatePercentile()
                .Where(u => u.Percentile > 100 - topPercentile).ToList();
            foreach (var disqusUserWithPercentile in users.Where(x => x.User.Id != OwnIds.REGOR_ID))
            {
                await _disqusClient.BanFromEszhaz(disqusUserWithPercentile, forumId);
                await _disqusClient.BlockUser(disqusUserWithPercentile.User.Id, BuiltInUsers.REGOR);
            }

            return users;
        }

        [HttpGet("forum-ban-and-block/remove/{forumId}")]
        public async Task<List<DisqusUserWithPercentile>> UnBanTopPercentileFromForumAndUnblock(
            [FromRoute] string forumId,
            [FromQuery] int topPercentile = 60)
        {
            var users = (await _disqusClient.GetAllUsersFromForum(forumId)).CalculatePercentile()
                .Where(u => u.Percentile > 100 - topPercentile).ToList();
            foreach (var disqusUserWithPercentile in users.Where(x => x.User.Id != OwnIds.REGOR_ID))
            {
                await _disqusClient.UnBanFromEszhaz(disqusUserWithPercentile, forumId);
                await _disqusClient.UnBlockUser(disqusUserWithPercentile.User.Id, BuiltInUsers.REGOR);
            }

            return users;
        }
    }
}