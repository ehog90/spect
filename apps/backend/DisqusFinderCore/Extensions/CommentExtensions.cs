using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;
using MongoDB.Driver;
using MoreLinq;

namespace DisqusFinderCore.Extensions
{
    public static class CommentExtensions
    {
        private static readonly MD5 Md5 = MD5.Create();

        public static Comment ToSavedComment(this DisqusComment disqusComment)
        {
            var authorBody = new AuthorBody
            {
                DisplayName = disqusComment.Author.DisplayName,
                UserId = disqusComment.Author.Id,
                UserName = disqusComment.Author.UserName
            };
            var messageBody = new MessageBody
            {
                Formatted = disqusComment.FormattedMessage,
                Hash = BitConverter.ToString(Md5.ComputeHash(Encoding.UTF8.GetBytes(disqusComment.RawMessage)))
                    .Replace("-", "")
                    .ToLowerInvariant(),
                Raw = disqusComment.RawMessage
            };
            var commentBody = new CommentBody
            {
                Author = authorBody,
                DisqusId = disqusComment.Id,
                Message = messageBody,
                Time = disqusComment.Created
            };
            var mediaContent = disqusComment.Media.Select(m => new LegacyMedia
            {
                ProviderName = m.ProviderName,
                ResolvedUrl = m.ResolvedUrl,
                ThumbnailUrl = m.ThumbnailUrl,
                DisqusMediaType = m.MediaType,
                Id = m.Id,
                Title = m.Title
            });
            return new Comment
            {
                CommentBody = commentBody,
                ParentCommentId = disqusComment.Parent,
                ForumId = disqusComment.ForumId,
                ThreadBody = null,
                UnsavedMedia = mediaContent,
                VotesData = new VoteData{Upvotes = new HashSet<string>(), Downvotes = new HashSet<string>()}
            };
        }

        public static Comment ToSavedComment(dynamic messageBodyOriginal, string forumId)
        {
            var authorOriginal = messageBodyOriginal.author;
            var authorBody = new AuthorBody
            {
                DisplayName = authorOriginal.name,
                UserId = authorOriginal.id,
                UserName = authorOriginal.username
            };
            var postOriginal = messageBodyOriginal.post;
            var messageOriginal = postOriginal?.messages;
            var rawMessage = Convert.ToString(messageOriginal?.raw);
            var hashValue = BitConverter.ToString(Md5.ComputeHash(Encoding.UTF8.GetBytes(rawMessage)))
                .Replace("-", "")
                .ToLowerInvariant();
            var messageBody = new MessageBody
            {
                Formatted = messageOriginal?.formatted,
                Hash = hashValue,
                Raw = messageOriginal?.raw
            };
            var commentBody = new CommentBody
            {
                Author = authorBody,
                DisqusId = messageBodyOriginal.id,
                Message = messageBody,
                Time = (DateTime) messageBodyOriginal.date
            };
            var mediaOriginal = postOriginal?.media as dynamic[];
            var mediaContent = new List<LegacyMedia>();
            if (mediaOriginal != null)
                mediaContent = mediaOriginal.Select(m => new LegacyMedia
                {
                    ProviderName = m.providerName,
                    ResolvedUrl = m.resolvedUrl,
                    ThumbnailUrl = m.thumbnailUrl,
                    DisqusMediaType = m.mediaType,
                    Id = m.id,
                    Title = m.title
                }).ToList();

            return new Comment
            {
                CommentBody = commentBody,
                ForumId = forumId,
                ParentCommentId = postOriginal.parent_post?.id,
                ThreadBody = new ThreadBody {ThreadId = messageBodyOriginal.thread_id},
                UnsavedMedia = mediaContent,
                VotesData = new VoteData{Upvotes = new HashSet<string>(), Downvotes = new HashSet<string>()}
            };
        }

        public static List<RecentUserActivity> GetRecentAciivityEntries(this List<Comment> comments)
        {
            return comments.GroupBy(c => c.ForumId).Select(cts =>
            {
                var byUser = cts.GroupBy(c => c.CommentBody.Author.UserId).Select(c => new RecentUserActivityUserEntry
                    {
                        UserId = c.Key, LastTime = c.MaxBy(ct => ct.CommentBody.Time).FirstOrDefault().CommentBody.Time,
                        Count = cts.Count(bu => bu.CommentBody.Author.UserId == c.Key)
                    })
                    .OrderByDescending(g => g.LastTime)
                    .ToList();
                return new RecentUserActivity {ForumId = cts.Key, Activity = byUser};
            }).ToList();
        }
    }
}