using System;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
    public sealed record BasicMediaInfo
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

        public float? Version { get; }

        public string? Path { get; }

        public BasicMediaInfo(string name, string authorId, bool isAnimated, DateTime lastTime, string resolvedUrl,
            string lastForum, int commentsCount, long size, string lastUserId, string lastUserName, float? version,
            string? path)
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
            Version = version;
            Path = path;
        }

        public static BasicMediaInfo FromMediaObject(MediaWithComments mediaWithComments)
        {
            Comment lastComment = null;
            var commentsCount = 0;
            foreach (var comment in mediaWithComments.Comments)
            {
                commentsCount++;
                if (lastComment is null || comment.CommentBody.Time > lastComment.CommentBody.Time)
                {
                    lastComment = comment;
                }
            }

            return new BasicMediaInfo(mediaWithComments.Name, mediaWithComments.Author?.UserId,
                mediaWithComments.IsAnimated, mediaWithComments.LastTime,
                mediaWithComments.MediaInfo?.ResolvedUrl, mediaWithComments.LastForum,
                commentsCount, mediaWithComments.Size,
                lastComment?.CommentBody.Author.UserId, lastComment?.CommentBody.Author.UserName, mediaWithComments.Version, mediaWithComments.Path);
        }
    }
}