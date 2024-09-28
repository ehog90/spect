using System;
using System.Collections.Generic;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Constants;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/tryout")]
    public class TryoutController : Controller
    {
        private readonly IFirebaseService _firebaseService;


        public TryoutController(IFirebaseService firebaseService)
        {
            _firebaseService = firebaseService;
        }
        
        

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