using System;
using System.Reactive.Linq;
using System.Threading;
using System.Threading.Tasks;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class SchedulingService : ISchedulingService
    {
        private readonly IMongoDao _mongoDao;
        private static readonly TimeSpan RegularCheckingInterval = TimeSpan.FromSeconds(60);


        public SchedulingService(
            IMongoDao mongoDao
        )
        {
            _mongoDao = mongoDao;

            var regularTimer = Observable.Interval(RegularCheckingInterval).StartWith(-1L);
            regularTimer.Subscribe(RegularCommentChecking);
        }

        private async void RegularCommentChecking(long _)
        {
            await CommentChecking(RegularCheckingInterval.TotalSeconds);
        }

        private async Task CommentChecking(double _)
        {
            await _mongoDao.EnrichStatsWithEmptyEntriesAsync(CancellationToken.None);
        }
    }
}