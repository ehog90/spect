using System;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Intermediate
{
    /// <summary>
    /// One vote a user cast, as the minimal projection of the comment it was cast on: only the fields the vote
    /// statistics and the comment list need, never the text, images or the other voters.
    /// </summary>
    [BsonIgnoreExtraElements]
    public sealed class CastVote
    {
        [BsonElement("id")] public string CommentId { get; set; }

        /// <summary>When the comment was posted (votes in <c>comments-all</c> carry no time of their own).</summary>
        [BsonElement("t")] public DateTime Time { get; set; }

        [BsonElement("f")] public string ForumId { get; set; }

        [BsonElement("th")] public string ThreadId { get; set; }

        [BsonElement("tn")] public string ThreadName { get; set; }

        [BsonElement("tl")] public string ThreadLink { get; set; }

        [BsonElement("a")] public string AuthorUserId { get; set; }

        [BsonElement("an")] public string AuthorDisplayName { get; set; }

        /// <summary>True for an upvote, false for a downvote.</summary>
        [BsonElement("up")] public bool Up { get; set; }
    }
}
