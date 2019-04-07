using System;
using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class BasicMediaInfo
    {
        public string Name { get; }
        public string AuthorId { get; }
        public bool IsAnimated { get; }
        public DateTime LastTime { get; }
        public string ResolvedUrl { get; }
        public string LastForum { get; }
        public int CommentsCount { get; }
        public long Size { get; }
        public string LastUserId { get; }
        public string LastUserName { get; }

        public BasicMediaInfo(string name, string authorId, bool isAnimated, DateTime lastTime, string resolvedUrl,
            string lastForum, int commentsCount, long size, string lastUserId, string lastUserName)
        {
            Name = name;
            AuthorId = authorId;
            IsAnimated = isAnimated;
            LastTime = lastTime;
            ResolvedUrl = resolvedUrl;
            LastForum = lastForum;
            CommentsCount = commentsCount;
            Size = size;
            LastUserId = lastUserId;
            LastUserName = lastUserName;
        }

        public static BasicMediaInfo FromMediaObject(MediaWithComments mediaWithComments)
        {
            var lastComment = mediaWithComments.Comments.OrderByDescending(x => x.CommentBody.Time).FirstOrDefault();

            return new BasicMediaInfo(mediaWithComments.Name, mediaWithComments.Author?.UserId, mediaWithComments.IsAnimated, mediaWithComments.LastTime,
                mediaWithComments.MediaInfo?.ResolvedUrl, mediaWithComments.LastForum, mediaWithComments.Comments.Count(), mediaWithComments.Size,
                lastComment?.CommentBody.Author.UserId, lastComment?.CommentBody.Author.UserName);
        }
    }

    public class BasicMediaInfoByForum
    {
        public List<BasicMediaInfo> SavedMediae { get; }
        public string Forum { get; }

        public BasicMediaInfoByForum(List<BasicMediaInfo> savedMediae, string forum)
        {
            SavedMediae = savedMediae.OrderByDescending(x => x.LastTime).ToList();
            Forum = forum;
        }
    }
}