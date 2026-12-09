using System;
using MongoDB.Bson.Serialization.Attributes;

namespace SpectBackend.Entities.Mongo
{
    /// <summary>
    /// Composite identity of a <see cref="TimestampedVote"/>: a vote is unique per (comment, voter).
    /// Used as the document <c>_id</c>, so uniqueness is enforced by the mandatory id index for free —
    /// no extra unique index, and no need to store commentId/voterId a second time as plain fields.
    /// </summary>
    public class TimestampedVoteKey
    {
        [BsonElement("c")] public string CommentId { get; set; }

        [BsonElement("u")] public string VoterUserId { get; set; }
    }

    /// <summary>
    /// Current, timed vote state for a single (comment, voter) pair, feeding the vote timeline.
    /// A cast (±1) upserts this row with its ingestion time; a retraction deletes it. The embedded
    /// <see cref="VoteData"/> on <see cref="Comment"/> remains the source of truth for aggregate counts.
    /// Field names are kept short on purpose: the collection grows one document per active vote.
    /// </summary>
    [BsonIgnoreExtraElements]
    public class TimestampedVote
    {
        [BsonId] public TimestampedVoteKey Id { get; set; }

        /// <summary>Forum the voted comment belongs to.</summary>
        [BsonElement("f")] public string ForumId { get; set; }

        /// <summary>Thread the voted comment belongs to.</summary>
        [BsonElement("t")] public string ThreadId { get; set; }

        /// <summary>+1 (up) or -1 (down); retractions are deleted rather than stored.</summary>
        [BsonElement("v")] public int Vote { get; set; }

        /// <summary>Author of the voted comment (the vote's recipient).</summary>
        [BsonElement("r")] public string RecipientUserId { get; set; }

        /// <summary>UTC time the vote was ingested.</summary>
        [BsonElement("ts")] public DateTime Time { get; set; }
    }
}
