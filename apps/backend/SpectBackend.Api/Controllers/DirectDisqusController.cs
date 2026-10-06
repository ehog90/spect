using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Constants;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/direct-disqus")]
    public class DirectDisqusController : Controller
    {
        private readonly IDisqusClient _disqusClient;

        public DirectDisqusController(IDisqusClient disqusClient)
        {
            _disqusClient = disqusClient;
        }

        [HttpGet("forum/users/{forumId}")]
        public async Task<List<DisqusUserWithPercentile>> GetForumUsers([FromRoute] string forumId)
        {
            return (await _disqusClient.GetAllUsersFromForum(forumId)).CalculatePercentile();
        }

        [HttpPost("forum/ban-block/{forumId}")]
        public async Task<List<DisqusUserWithPercentile>> BanTopPercentileFromForumAndBlock(
            [FromRoute] string forumId,
            [FromQuery] int topPercentile = 60)
        {
            var users = (await _disqusClient.GetAllUsersFromForum(forumId)).CalculatePercentile()
                .Where(u => u.Percentile > 100 - topPercentile).ToList();
            foreach (var disqusUserWithPercentile in users.Where(x => x.User.Id != OwnIds.REGOR_ID))
            {
                await _disqusClient.BanFromEszhaz(disqusUserWithPercentile.User, forumId);
                await _disqusClient.BlockUser(disqusUserWithPercentile.User.Id, BuiltInUsers.REGOR);
            }

            return users;
        }

        [HttpPost("forum/blocking/{userId}")]
        public async Task BlockUser(
            [FromRoute] string userId)
        {
            await _disqusClient.BlockUser(userId, BuiltInUsers.REGOR);
        }

        [HttpDelete("forum/blocking/{userId}")]
        public async Task UnblockUser(
            [FromRoute] string userId)
        {
            await _disqusClient.UnBlockUser(userId, BuiltInUsers.REGOR);
        }

        [HttpDelete("forum/ban-block/{forumId}")]
        public async Task<List<DisqusUserWithPercentile>> UnBanTopPercentileFromForumAndUnblock(
            [FromRoute] string forumId,
            [FromQuery] int topPercentile = 60)
        {
            var users = (await _disqusClient.GetAllUsersFromForum(forumId)).CalculatePercentile()
                .Where(u => u.Percentile > 100 - topPercentile).ToList();
            foreach (var disqusUserWithPercentile in users.Where(x => x.User.Id != OwnIds.REGOR_ID))
            {
                await _disqusClient.UnBanFromEszhaz(disqusUserWithPercentile.User, forumId);
                await _disqusClient.UnBlockUser(disqusUserWithPercentile.User.Id, BuiltInUsers.REGOR);
            }

            return users;
        }

        [HttpPost("forum/ban/{forumId}")]
        public async Task<List<DisqusUser>> BanAllFrom(
            [FromRoute] string forumId)
        {
            var users = await _disqusClient.GetAllUsersFromForum(forumId);
            foreach (var user in users.Where(x => x.Id != OwnIds.REGOR_ID))
            {
                await _disqusClient.BanFromEszhaz(user, forumId);
            }
            return users;
        }

        [HttpPost("forum/block/{forumId}")]
        public async Task<List<DisqusUser>> BlockAllFrom(
            [FromRoute] string forumId)
        {
            var users = await _disqusClient.GetAllUsersFromForum(forumId);
            foreach (var user in users.Where(x => x.Id != OwnIds.REGOR_ID))
            {
                await _disqusClient.BlockUser(user.Id, BuiltInUsers.REGOR);
            }
            return users;
        }

        [HttpDelete("forum/block/{forumId}")]
        public async Task<List<DisqusUser>> UnblockAllFrom(
            [FromRoute] string forumId)
        {
            var users = await _disqusClient.GetAllUsersFromForum(forumId);
            foreach (var user in users.Where(x => x.Id != OwnIds.REGOR_ID))
            {
                await _disqusClient.UnBlockUser(user.Id, BuiltInUsers.REGOR);
            }
            return users;
        }

        [HttpDelete("forum/ban/{forumId}")]
        public async Task<List<DisqusUser>> UnBanAllFrom(
            [FromRoute] string forumId)
        {
            var users = await _disqusClient.GetAllUsersFromForum(forumId);
            foreach (var user in users.Where(x => x.Id != OwnIds.REGOR_ID))
            {
                await _disqusClient.UnBanFromEszhaz(user, forumId);
            }

            return users;
        }
    }
}