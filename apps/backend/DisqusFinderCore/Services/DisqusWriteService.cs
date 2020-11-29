using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Interfaces;
using Microsoft.Extensions.Logging;

namespace DisqusFinderCore.Services
{
    public class DisqusWriteService : IDisqusWriteService
    {
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusClient _disqusClient;
        private readonly ILogger<DisqusWriteService> _logger;

        public DisqusWriteService(IMongoDao mongoDao, IUserService userService, IDisqusClient disqusClient,
            ILogger<DisqusWriteService> logger)
        {
            _mongoDao = mongoDao;
            _disqusClient = disqusClient;
            _logger = logger;
            var regularTimer = Observable.Interval(TimeSpan.FromHours(3)).StartWith(-1L);
            regularTimer.Subscribe(BlockTrolls);
        }

        private async void BlockTrolls(long _)
        {
            _logger.LogInformation("Checking for trolls");
            var trolls =
                (await _mongoDao.GetTopTrollsAsync(CancellationToken.None, TimeSpan.FromHours(100))).Where(t =>
                    t.UserId != OwnIds.REGOR_ID).ToList();
            var allRobots = await _mongoDao.GetAllRobotsAsync(CancellationToken.None);
            foreach (var troll in trolls)
            {
                await _disqusClient.BlockUser(troll.UserId, BuiltInUsers.REGOR);
                var comments =
                    await _mongoDao.GetLastCommentsForUserAsync(CancellationToken.None, troll.UserId,
                        TimeSpan.FromHours(3));
                foreach (var comment in comments)
                {
                    foreach (var robot in allRobots)
                    {
                        //   await _disqusClient.ReportComment(comment, robot);
                    }
                }
            }
            _logger.LogInformation("All trolls are blocked.");
        }


        public async Task HandleVote(DisqusVote disqusVote)
        {
            await _mongoDao.AppendVoteAsync(disqusVote);
        }
    }
}