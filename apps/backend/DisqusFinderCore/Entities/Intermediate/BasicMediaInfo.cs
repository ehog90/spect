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
        [JsonIgnore]
        public string LastForum { get; }
        public int CommentsCount { get; }
        public long Size { get; }


        public BasicMediaInfo(string name, string authorId, bool isAnimated, DateTime lastTime, string resolvedUrl, string lastForum, int commentsCount, long size)
        {
            Name = name;
            AuthorId = authorId;
            IsAnimated = isAnimated;
            LastTime = lastTime;
            ResolvedUrl = resolvedUrl;
            LastForum = lastForum;
            CommentsCount = commentsCount;
            Size = size;
        }

        public static BasicMediaInfo FromMediaObject(Media media)
        {
            return new BasicMediaInfo(media.Name, media.Author?.UserId, media.IsAnimated, media.LastTime,
                media.MediaInfo?.ResolvedUrl, media.LastForum, media.Comments.Count(), media.Size);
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