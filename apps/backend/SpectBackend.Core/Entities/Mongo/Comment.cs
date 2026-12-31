using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;
using SpectBackend.Constants;
using SpectBackend.Extensions;

namespace SpectBackend.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class ThreadBody
    {
        [BsonElement("threadId")] public string ThreadId { get; set; }

        [BsonElement("name")] public string Name { get; set; }

        [BsonElement("link")] public string Link { get; set; }
        
        [BsonElement("created")] public DateTime? Created { get; set; }

        [BsonElement("slug")] public string Slug { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class CommentBody
    {
        [BsonElement("disqusId")] public string DisqusId { get; set; }

        [BsonElement("time")] public DateTime Time { get; set; }

        [BsonElement("message")] public MessageBody Message { get; set; }

        [BsonElement("author")] public AuthorBody Author { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class AuthorBody
    {
        [BsonElement("username")] public string UserName { get; set; }

        [BsonElement("displayName")] public string DisplayName { get; set; }

        [BsonElement("userId")] public string UserId { get; set; }

        public String HashAuthor()
        {
            var md5 = MD5.Create();
            return BitConverter.ToString(md5.ComputeHash(Encoding.UTF8.GetBytes($"_{UserName}_{DisplayName}_")))
                .Replace("-", "")
                .ToLowerInvariant();
        }

        private sealed class UserIdEqualityComparer : IEqualityComparer<AuthorBody>
        {
            public bool Equals(AuthorBody x, AuthorBody y)
            {
                if (ReferenceEquals(x, y)) return true;
                if (ReferenceEquals(x, null)) return false;
                if (ReferenceEquals(y, null)) return false;
                if (x.GetType() != y.GetType()) return false;
                return string.Equals(x.UserId, y.UserId);
            }

            public int GetHashCode(AuthorBody obj)
            {
                return (obj.UserId != null ? obj.UserId.GetHashCode() : 0);
            }
        }

        public static IEqualityComparer<AuthorBody> UserIdComparer { get; } = new UserIdEqualityComparer();
    }

    [BsonIgnoreExtraElements]
    public class MessageBody
    {
        [BsonElement("raw")] public string Raw { get; set; }

        [BsonElement("formatted")] public string Formatted { get; set; }

        [BsonElement("hash")] public string Hash { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class LegacyMedia
    {
        [BsonElement("prN")] public string ProviderName { get; set; }

        [BsonElement("rUrl")] public string ResolvedUrl { get; set; }

        [BsonElement("tUrl")] public string ThumbnailUrl { get; set; }

        [BsonElement("dMt")] public string DisqusMediaType { get; set; }

        [BsonElement("id")] public string Id { get; set; }

        [BsonElement("title")] public string Title { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class VoteData
    {
        [BsonElement("up")] public HashSet<string> Upvotes { get; set; }
        [BsonElement("down")] public HashSet<string> Downvotes { get; set; }
    }


    /// <summary>The <c>geo</c> field the geolocation step of spect-ai-pipeline stores on a comment.</summary>
    [BsonIgnoreExtraElements]
    public class CommentGeo
    {
        [BsonElement("at")] public DateTime? At { get; set; }

        [BsonElement("places")] public List<CommentPlace> Places { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class CommentPlace
    {
        [BsonElement("label")] public string Label { get; set; }

        [BsonElement("zoom")] public double? Zoom { get; set; }

        [BsonElement("approximate")] public bool Approximate { get; set; }

        /// <summary>Null when the geocoder did not find the place.</summary>
        [BsonElement("geocoded")] public GeocodedPlace Geocoded { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class GeocodedPlace
    {
        [BsonElement("lat")] public double Lat { get; set; }

        [BsonElement("lon")] public double Lon { get; set; }

        [BsonElement("address")] public string Address { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class Comment
    {
        [BsonIgnoreIfDefault]
        [BsonIgnoreIfNull]
        [JsonIgnore]
        public ObjectId Id { get; set; }

        [BsonElement("forum")] public string ForumId { get; set; }

        [BsonElement("p")] public string ParentCommentId { get; set; }

        [BsonElement("comment")] public CommentBody CommentBody { get; set; }

        [BsonElement("thread")] public ThreadBody ThreadBody { get; set; }

        [BsonElement("nsMedia")] public IEnumerable<LegacyMedia> UnsavedMedia { get; set; }

        [BsonElement("images")] public IEnumerable<MediaWithComments> Images { get; set; }
        [BsonElement("votes")] public VoteData VotesData { get; set; }

        /// <summary>The places the geolocation step of spect-ai-pipeline found in the text; null when it has not
        /// analysed the comment.</summary>
        [BsonElement("geo")] [BsonIgnoreIfNull] public CommentGeo Geo { get; set; }

        public string ToRawString(int index = 0)
        {
            var builder = new StringBuilder();
            var formattedIndex = index == 0 ? string.Empty : $"{index}.";
            var meta =
                $"| {formattedIndex} {CommentBody.Author.DisplayName} ({CommentBody.Author.UserName}, User ID: {CommentBody.Author.UserId}) - {ForumId} - {CommentBody.Time} - Disqus ID: {CommentBody.DisqusId} |";
            for (var i = 0; i < meta.Length; ++i) builder.Append('-');
            builder.Append("\r\n");
            builder.Append(meta);
            builder.Append("\r\n");
            for (var i = 0; i < meta.Length; ++i) builder.Append('-');
            builder.Append("\r\n\r\n");
            builder.Append(CommentBody.Message.Raw);
            builder.Append("\r\n\r\n");
            builder.Append($" - Komment Hardlink: {GetCommentHardLink()}");
            builder.Append("\r\n\r\n");
            return builder.ToString();
        }

        public Comment Clone() => (Comment) MemberwiseClone();
        public bool IsRegorable() => CommentBody.Message.Raw.IsRegorable();
        
        public bool ContainsVerticallyAndUpperCase(string str) => CommentBody.Message.Raw.IsContainsVerticallyAndUpperCase(str);
        public bool IsAuthorOf(IEnumerable<string> userIds) => userIds.Any(u => u == CommentBody.Author.UserId);
        public bool IsAuthorOf(params string[] userIds) => userIds.Any(u => u == CommentBody.Author.UserId);

        public bool IsMine()
        {
            return IsAuthorOf(new[] {OwnIds.REGOR_ID, OwnIds.REGOBOT_ID});
        }

        public string GetCommentHardLink()
        {
            if (!string.IsNullOrEmpty(ThreadBody.Slug))
            {
                return
                    $"https://disqus.com/home/discussion/{ForumId}/{ThreadBody.Slug}/#comment-{CommentBody.DisqusId}";
            }

            return ThreadBody.Link + $"#comment-{CommentBody.DisqusId}";
        }
    }
}