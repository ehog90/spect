using System;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Connections.Features;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/migration")]
    public class MigrationController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IUserStatusService _userStatusService;
        private readonly IDisqusSchedulerService _disqusScheduler;
        private readonly IConfigService _configService;
        private readonly IUserService _userService;

        public MigrationController(IMongoDao mongoDao, IUserStatusService userStatusService,
            IDisqusSchedulerService disqusScheduler, IConfigService configService, IUserService userService)
        {
            _mongoDao = mongoDao;
            _userStatusService = userStatusService;
            _disqusScheduler = disqusScheduler;
            _configService = configService;
            _userService = userService;
        }

        private async Task UpsertUser(string userId)
        {
            var userData = await _userStatusService.GetStatusForUser(userId);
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

            _userService.UpdateWatchedUsers();

            return new OkObjectResult(DateTime.Now);
        }

        [HttpGet("copy-temp-comments")]
        public async Task<ActionResult<object>> AddCommentsToTemporaryCollection()
        {
            Stopwatch stopwatch = Stopwatch.StartNew();
            await _mongoDao.AddCommentsToTemporaryCollection();
            stopwatch.Stop();
            return new OkObjectResult(
                $"Comment copying to temp collection done, it was taken {stopwatch.Elapsed} to finish");
        }

        [HttpGet("migrate-users")]
        public async Task<ActionResult<object>> MigrateUsers()
        {
            _configService.CommentCheckingEnabled = false;
            Console.WriteLine("Disabling comment checking...");
            await Task.Delay(TimeSpan.FromSeconds(90));
            Console.WriteLine("Erasing Users collection...");
            await _mongoDao.EraseUsers();
            var migrationWatch = Stopwatch.StartNew();
            Console.WriteLine("Users collection erased. Adding users to users collection from comments data...");
            var cursorAsync = await _mongoDao.GetTemporaryAllCommentsCursor();
            while (cursorAsync.MoveNext())
            {
                foreach (var comment in cursorAsync.Current)
                {
                    if (!await _mongoDao.IsUserSaved(comment.CommentBody.Author.UserId))
                    {
                        await UpsertUser(comment.CommentBody.Author.UserId);
                    }

                    await _mongoDao.UpdateUserStatistics(comment);
                }
            }

            migrationWatch.Stop();
            await MigrateWatchedUsers();
            Console.WriteLine(
                "Done. Enabling comment checking and fetching comments written during the migration period");
            _configService.CommentCheckingEnabled = true;
            var commentCheckingWatch = Stopwatch.StartNew();
            await _disqusScheduler.GetCommentsForCustomPeriod(migrationWatch.Elapsed + TimeSpan.FromMinutes(1));
            commentCheckingWatch.Stop();
            return new OkObjectResult(
                $"Migration done, it was taken {migrationWatch.Elapsed} to finish, comment checking during the migration period was {commentCheckingWatch.Elapsed}");
        }

        [HttpGet("load-comments")]
        public async Task<ActionResult<object>> LoadCommentsFor([FromQuery] int hours = 24)
        {
            TimeSpan safePeriod = TimeSpan.FromSeconds(90);
            Console.WriteLine("Disabling comment checking...");
            TimeSpan initPeriod = safePeriod;
            _configService.CommentCheckingEnabled = false;
            await Task.Delay(safePeriod);
            TimeSpan timeToFetch = TimeSpan.FromHours(hours);
            TimeSpan allTime = TimeSpan.Zero;
            TimeSpan elapsed;
            do
            {
                var commentCheckingWatch = Stopwatch.StartNew();
                Console.WriteLine("Fetching comments...");
                await _disqusScheduler.GetCommentsForCustomPeriod(timeToFetch);
                commentCheckingWatch.Stop();
                allTime = allTime + commentCheckingWatch.Elapsed;
                elapsed = commentCheckingWatch.Elapsed + initPeriod;
                initPeriod = TimeSpan.Zero;
                timeToFetch = elapsed;
            } while (elapsed > safePeriod);

            _configService.CommentCheckingEnabled = true;
            return new OkObjectResult($"Comment fetching done, it was taken {allTime} to finish.");
        }

        [HttpGet("populate-keywords")]
        public async Task<ActionResult<object>> PopulateKeywords()
        {
            Stopwatch stopwatch = Stopwatch.StartNew();
            await _mongoDao.PopulateKeywords();
            stopwatch.Stop();
            return new OkObjectResult($"Keywords populated: {stopwatch.Elapsed}");
        }

        [HttpGet("populate-historic-benchmarks")]
        public async Task<ActionResult<object>> PopulateHistoricBenchmarks()
        {
            Stopwatch stopwatch = Stopwatch.StartNew();
            await _mongoDao.PopulateHistoricBenchmarkFromTempUsers();
            stopwatch.Stop();
            return new OkObjectResult($"Historic benchmark populated: {stopwatch.Elapsed}");
        }
    }
}