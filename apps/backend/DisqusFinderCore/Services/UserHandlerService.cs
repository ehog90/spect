using System;
using System.Linq;
using System.Reactive.Linq;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class UserHandlerService : IUserHandlerService
    {
        private readonly IMongoDAO _dao;
        private readonly IDisqusEnricher _disqusEnricher;
        private readonly IUserStatusService _userStatusService;
        private readonly IConfigService _configService;

        public UserHandlerService(
            IMongoDAO dao,
            IDisqusEnricher disqusEnricher,
            IConfigService configService,
            IUserStatusService userStatusService)
        {
            _dao = dao;
            _disqusEnricher = disqusEnricher;
            _configService = configService;
            _userStatusService = userStatusService;
            var timer = Observable.Interval(TimeSpan.FromHours(6));
            timer.Subscribe(CheckDeletedWatchedUsers);
            CheckDeletedWatchedUsers(0);
        }

        private async void CheckDeletedWatchedUsers(long obj)
        {
            if (!_configService.CommentCheckingEnabled)
            {
                return;
            }
            
            var allWatchedUserIds = (await _dao.GetWatchedUserIdsIncludeLabelled()).ToHashSet();
            Console.WriteLine($"[UserHandlerService] Checking deletion of {allWatchedUserIds.Count} users");

            foreach (var watchedUserId in allWatchedUserIds)
            {
                var userStatus = await _userStatusService.GetStatusForUser(watchedUserId);
                if (userStatus.Item2 != null)
                {
                    await _dao.UpsertUser(watchedUserId, userStatus.Item2, userStatus.Item1);
                }
            }

            Console.WriteLine($"[UserHandlerService] Checking finished for {allWatchedUserIds.Count} users");
        }
    }
}