using System;
using System.Linq;
using System.Reactive.Linq;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class UserHandlerService : IUserHandlerService
    {
        private readonly IMongoDAO _dao;
        private readonly IDisqusEnricher _disqusEnricher;

        public UserHandlerService(IMongoDAO dao, IDisqusEnricher disqusEnricher)
        {
            _dao = dao;
            _disqusEnricher = disqusEnricher;
            var timer = Observable.Interval(TimeSpan.FromHours(6));
            timer.Subscribe(CheckDeletedWatchedUsers);
            CheckDeletedWatchedUsers(0);
        }

        private async void CheckDeletedWatchedUsers(long obj)
        {
            var watchedUsers = _dao.GetExistingWatchedUsers().ToList();
            Console.WriteLine($"[UserHandlerService] Checking deletion of {watchedUsers.Count} users");
            
            foreach (var watchedEntity in watchedUsers)
            {
                var userStatus = await _disqusEnricher.GetStatusForUser(watchedEntity.EntityId);
                if (userStatus == EntityStatus.DELETED)
                {
                    _dao.SetUserAsDeleted(watchedEntity.EntityId);
                }
            }
            Console.WriteLine($"[UserHandlerService] Checking finished for {watchedUsers.Count} users");
        }
    }
}