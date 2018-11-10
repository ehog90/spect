using System;
using System.Linq;
using System.Threading.Tasks;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Connections.Features;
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

            foreach (var watchedEntity in watchedUsers)
            {
                await UpsertUser(watchedEntity.EntityId);
                await _mongoDao.WatchUser(watchedEntity.EntityId);
            }

            return new OkObjectResult(DateTime.Now);
        }

        [HttpGet("copy-temp-comments")]
        public async Task<ActionResult<object>> AddCommentsToTemporaryCollection()
        {
            await _mongoDao.AddCommentsToTemporaryCollection();
            return new OkObjectResult(DateTime.Now);
        }

        [HttpGet("migrate-users")]
        public async Task<ActionResult<object>> MigrateUsers()
        {
            Console.WriteLine("Erasing Users collection...");
            await _mongoDao.EraseUsers();
            Console.WriteLine("Users collection erased. Adding users to users collection from comments data...");
            var cursorAsync = await _mongoDao.GetTemporaryAllCommentsCursor();
            while (cursorAsync.MoveNext())
            {
                foreach (var comment in cursorAsync.Current)
                {
                    if (!await _mongoDao.IsUserSaved(comment.CommentBody.Author.UserId))
                    {
                        //Ez bizony SOROS végrehajtású ciklus :D)
                        await UpsertUser(comment.CommentBody.Author.UserId);
                    }

                    await _mongoDao.UpdateUserStatistics(comment);
                }
            }

            Console.WriteLine("Done.");
            return new OkObjectResult(DateTime.Now);
        }
    }
}