using System;
using DisqusFinderCore.Entities.Mongo;
using RestSharp.Deserializers;

namespace DisqusFinderCore.Entities
{
    public class DisqusPostDetails
    {
        [DeserializeAs(Name = "feed")] public string Feed { get; set; }
        [DeserializeAs(Name = "canModerate")] public bool CanModerate { get; set; }
        [DeserializeAs(Name = "author")] public string AuthorId { get; set; }
        [DeserializeAs(Name = "dislikes")] public long Dislikes { get; set; }
        [DeserializeAs(Name = "likes")] public long Likes { get; set; }
        [DeserializeAs(Name = "message")] public string Message { get; set; }
        [DeserializeAs(Name = "isSpam")] public bool IsSpam { get; set; }
        [DeserializeAs(Name = "isDeleted")] public bool IsDeleted { get; set; }
        [DeserializeAs(Name = "category")] public string Category { get; set; }
        [DeserializeAs(Name = "clean_title")] public string CleanTitle { get; set; }
        [DeserializeAs(Name = "userScore")] public long UserScore { get; set; }
        [DeserializeAs(Name = "id")] public string Id { get; set; }
        [DeserializeAs(Name = "signedLink")] public string SignedLink { get; set; }
        [DeserializeAs(Name = "createdAt")] public DateTime CreatedAt { get; set; }
        [DeserializeAs(Name = "hasStreaming")] public bool HasStreaming { get; set; }
        [DeserializeAs(Name = "raw_message")] public string RawMessage { get; set; }
        [DeserializeAs(Name = "isClosed")] public bool IsClosed { get; set; }
        [DeserializeAs(Name = "link")] public string Link { get; set; }
        [DeserializeAs(Name = "slug")] public string Slug { get; set; }
        [DeserializeAs(Name = "forum")] public string ForumID { get; set; }
        [DeserializeAs(Name = "posts")] public long Posts { get; set; }
        [DeserializeAs(Name = "title")] public string Title { get; set; }

        public ThreadBody ToSavedThreadBody()
        {
            return new ThreadBody {ThreadId = Id, Created = CreatedAt, Link = Link, Name = Title, Slug = Slug};
        }
    }
}