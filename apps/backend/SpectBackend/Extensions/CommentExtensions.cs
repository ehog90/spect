using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using MoreLinq.Extensions;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Extensions
{
    public static class CommentExtensions
    {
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