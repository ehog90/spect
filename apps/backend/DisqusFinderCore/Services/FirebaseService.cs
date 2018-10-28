using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Headers;
using DisqusFinderCore.Entities.Firebase;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Firebase
{
    public class FirebaseService : IFirebaseService
    {
        private static readonly Tuple<string, string> AuthHeader =
            new Tuple<string, string>("Authorization", "key=***REMOVED***");

        private readonly HttpClient _httpClient = new HttpClient();
        private readonly IMongoDAO _mongoDao;

        public FirebaseService(IMongoDAO mongoDao)
        {
            _mongoDao = mongoDao;
            _httpClient.BaseAddress = new Uri("https://fcm.googleapis.com/");
            _httpClient.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        }


        //TODO: refactor these.
        public void NotifyPastes(List<Comment> comments)
        {
            if (comments.Count == 0) return;
            var sendTo = _mongoDao.GetFirebaseRegistrations().Where(x => x.Properties.NotifyPastes);
            var notif = new FirebaseNotification
            {
                Type = "paste",
                Pairs = comments.GroupBy(c => c.ForumId).Select(g =>
                    new FirebasePair
                    {
                        Forum = g.Key,
                        Users = g.Select(c => c.CommentBody.Author.DisplayName).OrderBy(x => x)
                    }).OrderBy(x => x.Forum)
            };
            var message = GetMessage(sendTo.Select(s => s.RegistrationId), notif);
            SendMessage(message, "pastes");
        }

        public void NotifyRegoring(List<Comment> comments)
        {
            if (comments.Count == 0) return;
            var watchedForums = _mongoDao.GetAllWatchedForums();
            var sendTo = _mongoDao.GetFirebaseRegistrations().Where(x => x.Properties.NotifyRegoring);
            var notif = new FirebaseNotification
            {
                Type = "regoring",
                Pairs = comments.GroupBy(c => c.ForumId).Select(g =>
                    new FirebasePair
                    {
                        Forum = watchedForums.FirstOrDefault(y => y.DisqusID == g.Key)?.Name ?? g.Key,
                        Users = g.Select(c => c.CommentBody.Author.DisplayName).OrderBy(x => x).Distinct()
                    }).OrderBy(x => x.Forum)
            };
            var message = GetMessage(sendTo.Select(s => s.RegistrationId), notif);
            SendMessage(message, "regorings");
        }

        private FirebaseMessage<T> GetMessage<T>(IEnumerable<string> registrationIds, T data, int ttl = 600)
        {
            return new FirebaseMessage<T>
            {
                RegistrationIds = registrationIds,
                Data = data,
                TimeToLive = ttl
            };
        }

        private async void SendMessage<T>(FirebaseMessage<T> message, string topic)
        {
            try
            {
                await _httpClient.PostJsonAsync<object>("fcm/send", message, new[] {AuthHeader});
                Console.WriteLine($"Firebase message successfully sent to clients ({topic}).");
            }
            catch (Exception e)
            {
                Console.WriteLine($"Error during sending the firebase message ({topic}) to clients: {e}");
            }
        }
    }
}