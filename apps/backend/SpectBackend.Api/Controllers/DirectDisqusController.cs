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
    /// <summary>Direct Disqus moderation operations: ban and block users by forum or individually.</summary>
    [Route("/api/direct-disqus")]
    public class DirectDisqusController : Controller
    {
        private readonly IDisqusClient _disqusClient;

        public DirectDisqusController(IDisqusClient disqusClient)
        {
            _disqusClient = disqusClient;
        }

        /// <summary>Returns all users of a forum together with their activity percentile.</summary>
        /// <param name="forumId">Disqus forum short name.</param>
        [HttpGet("forum/users/{forumId}")]
        public async Task<List<DisqusUserWithPercentile>> GetForumUsers([FromRoute] string forumId)
        {
            return (await _disqusClient.GetAllUsersFromForum(forumId)).CalculatePercentile();
        }

        /// <summary>Bans users above a given activity percentile from the forum and blocks them from the bot account.</summary>
        /// <param name="forumId">Disqus forum short name.</param>
        /// <param name="topPercentile">Users whose percentile exceeds <c>100 - topPercentile</c> are targeted (default 60).</param>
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

        /// <summary>Blocks a single user from the bot account.</summary>
        /// <param name="userId">Disqus user ID to block.</param>
        [HttpPost("forum/blocking/{userId}")]
        public async Task BlockUser(
            [FromRoute] string userId)
        {
            await _disqusClient.BlockUser(userId, BuiltInUsers.REGOR);
        }

        /// <summary>Removes the block on a single user from the bot account.</summary>
        /// <param name="userId">Disqus user ID to unblock.</param>
        [HttpDelete("forum/blocking/{userId}")]
        public async Task UnblockUser(
            [FromRoute] string userId)
        {
            await _disqusClient.UnBlockUser(userId, BuiltInUsers.REGOR);
        }

        /// <summary>Removes the ban and unblocks users above a given activity percentile.</summary>
        /// <param name="forumId">Disqus forum short name.</param>
        /// <param name="topPercentile">Percentile threshold used when the users were originally banned (default 60).</param>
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

        /// <summary>Bans every user in a forum (excluding the bot account) from the bot's eszhaz forum.</summary>
        /// <param name="forumId">Disqus forum short name.</param>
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

        /// <summary>Blocks every user in a forum (excluding the bot account) from the bot account.</summary>
        /// <param name="forumId">Disqus forum short name.</param>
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

        /// <summary>Unblocks every user in a forum from the bot account.</summary>
        /// <param name="forumId">Disqus forum short name.</param>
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

        /// <summary>Unbans every user in a forum from the bot's eszhaz forum.</summary>
        /// <param name="forumId">Disqus forum short name.</param>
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