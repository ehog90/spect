using System;
using System.Collections.Generic;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Constants;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Developer-only test endpoints for exercising internal services without real data.</summary>
    [Route("/api/tryout")]
    public class TryoutController : Controller
    {
        private readonly IFirebaseService _firebaseService;


        public TryoutController(IFirebaseService firebaseService)
        {
            _firebaseService = firebaseService;
        }


        /// <summary>Sends a synthetic Firebase push notification to verify the notification pipeline.</summary>
        /// <param name="message">Notification message text.</param>
        /// <param name="count">Number of identical notifications to send (default 1).</param>
        /// <param name="userId">Disqus user ID to attribute the test comment to; defaults to the built-in regor ID.</param>
        [HttpGet("firebase/comment")]
        public async void TestFirebaseComment([FromQuery] string message, [FromQuery] int count = 1, [FromQuery] string userId = null)
        {
            MessageBody messageBody = new MessageBody();
            messageBody.Raw = message;
            messageBody.Formatted = message;

            CommentBody commentBody = new CommentBody();
            commentBody.Time = DateTime.Now;
            commentBody.Message = messageBody;
            commentBody.DisqusId = "548745";

            AuthorBody authorBody = new AuthorBody();
            authorBody.UserId = "regor";
            authorBody.UserId = userId ?? OwnIds.REGOR_ID;
            authorBody.UserName = "regor90";
            authorBody.DisplayName = "regor";

            ThreadBody threadBody = new ThreadBody();
            threadBody.Name = "Teszt";
            threadBody.Link = "https://disqus.com";
            threadBody.Slug = "teszt";
            threadBody.Created = DateTime.Now;
            threadBody.ThreadId = "aaaa";


            Comment comment = new Comment();
            comment.CommentBody = commentBody;
            comment.ThreadBody = threadBody;
            comment.CommentBody.Author = authorBody;
            comment.ForumId = "channel-lopotok";

            var comments = new List<Comment>();
            for (int i = 0; i < count; ++i)
            {
                comments.Add(comment);
            }
            await _firebaseService.NotifyAsync(comments, "r");
            await _firebaseService.NotifyAsync(comments, "p");
        }
    }
}