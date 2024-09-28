using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using FirebaseAdmin.Messaging;
using Microsoft.Extensions.Logging;
using SpectBackend.Entities.Firebase;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class FirebaseService : IFirebaseService
    {

        private readonly IMongoDao _mongoDao;
        private readonly ILogger<FirebaseService> _logger;

        public FirebaseService(IMongoDao mongoDao, ILogger<FirebaseService> logger)
        {
            _mongoDao = mongoDao;
            _logger = logger;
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
            var regIds = sendTo.Select(s => s.RegistrationId);
            await SendFirebaseMessages(regIds, notif);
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
            var regIds = sendTo.Select(s => s.RegistrationId);
            await SendFirebaseMessages(regIds, notif);
        }

        private async Task SendFirebaseMessages(IEnumerable<string> registrationIds, FirebaseNotification notification)
        {
            var messaging = FirebaseMessaging.DefaultInstance;
            var notificationBody = notification.ToDictionary();
            foreach (var registrationId in registrationIds)
            {
                var message = new Message()
                {
                    Notification = new Notification { },
                    Data = notificationBody,
                    Token = registrationId,
                };
                try
                {
                    var result = await messaging.SendAsync(message);
                    if (!string.IsNullOrEmpty(result))
                    {
                        _logger.LogInformation($"Firebase message sent successfully.");
                    }
                    else
                    {
                        _logger.LogError("Error during sending the firebase message to clients");
                    }
                }
                catch (Exception exception)
                {
                      _logger.LogError($"Error during sending the firebase message to clients: ${exception}");
                }


            }

        }

    }
}