using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using SpectBackend.Entities.Firebase;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class FirebaseService : IFirebaseService
    {
        private static readonly Tuple<string, string> AuthHeader =
            new Tuple<string, string>("Authorization", "key=***REMOVED***");

        private readonly HttpClient _httpClient = new HttpClient();
        private readonly IMongoDao _mongoDao;
        private readonly ILogger<FirebaseService> _logger;

        public FirebaseService(IMongoDao mongoDao, ILogger<FirebaseService> logger)
        {
            _mongoDao = mongoDao;
            _logger = logger;
            _httpClient.BaseAddress = new Uri("https://fcm.googleapis.com/");
            _httpClient.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        }

        public async Task NotifyAsync(List<Comment> comments, string type)
        {
            if (comments.Count == 1)
                await NotifyAsync(comments[0], type == "r" ? "r" : "p");
            else if (comments.Count > 1) await NotifyMultiAsync(comments.Count, type == "r" ? "mr" : "mp");
        }


        //TODO: refactor these.
        public async Task NotifyAsync(Comment comment, string type)
        {
            var watchedForums = await _mongoDao.GetActiveWatchedForumsAsync();
            var sendTo = (await _mongoDao.GetFirebaseRegistrationsAsync(CancellationToken.None))
                .Where(x => type == "r" ? x.Properties.NotifyRegoring : x.Properties.NotifyPastes);
            var user = await _mongoDao.GetUserAsync(comment.CommentBody.Author.UserId);
            if (user == null)
            {
                return;
            }

            var isBlocked = user.Blocked;
            var commentMesageRaw = (comment.CommentBody.Message.Raw ?? string.Empty).RemoveHtml();
            var commentMessage = commentMesageRaw.Length > 128
                ? commentMesageRaw.Substring(0, 128) + '…'
                : commentMesageRaw;

            var customName = user.CustomName;
            var userName = comment.CommentBody.Author.DisplayName;
            var displayName = customName ?? userName;

            var notif = new FirebaseNotification
            {
                Type = type,
                Blocked = isBlocked,
                Forum = watchedForums.FirstOrDefault(y => y.DisqusID == comment.ForumId)?.Name ?? comment.ForumId,
                UserName = comment.CommentBody.Author.UserName,
                DisplayName = displayName,
                Message = commentMessage.RemoveHtml(),
                Link = comment.GetCommentHardLink()
            };
            var message = GetMessage(sendTo.Select(s => s.RegistrationId), notif);
            SendMessage(message, "regorings");
        }

        private async Task NotifyMultiAsync(int count, string type)
        {
            var sendTo = (await _mongoDao.GetFirebaseRegistrationsAsync(CancellationToken.None))
                .Where(x => type == "mr" ? x.Properties.NotifyRegoring : x.Properties.NotifyPastes);
            var notif = new FirebaseNotification
            {
                Type = type,
                Message = count.ToString()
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
                _logger.LogInformation($"Firebase message successfully sent to clients ({topic}).");
                await _httpClient.PostJsonAsync<object>("fcm/send", message, new[] { AuthHeader });
            }
            catch (Exception e)
            {
                _logger.LogError($"Error during sending the firebase message ({topic}) to clients: {e}");
            }
        }
    }
}