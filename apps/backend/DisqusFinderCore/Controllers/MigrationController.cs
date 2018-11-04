using System;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/migration")]
    public class MigrationController : Controller
    {
        private readonly IMongoDAO _mongoDao;
        private IDisqusEnricher _disqusEnricher;

        public MigrationController(IMongoDAO mongoDao, IDisqusEnricher disqusEnricher)
        {
            _mongoDao = mongoDao;
            _disqusEnricher = disqusEnricher;
        }

        private async Task UpsertUser(string userId)
        {
            var userData = await _disqusEnricher.GetStatusForUser(userId);
            if (userData.Item2 != null)
            {
                await _mongoDao.UpsertUser(userId, userData.Item2, userData.Item1);
            }
        }

        [HttpGet("watched-blocked-users")]
        public async Task<ActionResult<object>> MigrateWatchedUsers()
        {
            var watchedUsers = _mongoDao.GetExistingWatchedUsers().ToList();
            var blockedUsers = _mongoDao.GetAllBlockedUsers().ToList();

            foreach (var watchedEntity in watchedUsers)
            {
                await UpsertUser(watchedEntity.EntityId);
                await _mongoDao.WatchUser(watchedEntity.EntityId);
            }

            foreach (var blockedUser in blockedUsers)
            {
                await UpsertUser(blockedUser.UserId);
                await _mongoDao.BlockUser(blockedUser.UserId);
            }

            return new OkObjectResult(DateTime.Now);
        }
    }
}