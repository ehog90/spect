using System;
using System.Collections.Generic;
using System.Linq;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class VoteService : IVoteService
    {
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusClient _disqusClient;

        public VoteService(IMongoDao mongoDao, IUserService userService, IDisqusClient disqusClient)
        {
            _mongoDao = mongoDao;
            _disqusClient = disqusClient;
            var regularTimer = Observable.Interval(TimeSpan.FromHours(3)).StartWith(-1L);
            regularTimer.Subscribe(BlockTrolls);
        }

        private async void BlockTrolls(long _)
        {
            Console.WriteLine($"[VoteService] Checking for trolls");
            var trolls =
                (await _mongoDao.GetTopTrollsAsync(CancellationToken.None, TimeSpan.FromHours(100))).Where(t =>
                    t.UserId != OwnIds.REGOR_ID).ToList();
            foreach (var troll in trolls)
            {
                await _disqusClient.BlockUser(troll.UserId);
            }

            Console.WriteLine($"[VoteService] All trolls are blocked.");
        }


        public async Task HandleVote(DisqusVote disqusVote)
        {
            await _mongoDao.AppendVoteAsync(disqusVote);
        }
    }
}