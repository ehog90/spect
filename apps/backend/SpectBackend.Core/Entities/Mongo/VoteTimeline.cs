using System;
using System.Collections.Generic;

namespace SpectBackend.Entities.Mongo
{
    /// <summary>
    /// A single thing that happened on the timeline — a vote being cast, a comment coming in, or a
    /// reply being posted — carrying the <c>time</c> it occurred so a client can replay the window
    /// along a slider.
    /// </summary>
    public class VoteTimelineEvent
    {
        /// <summary>"vote", "comment", or "reply".</summary>
        public string Type { get; set; }

        public DateTime Time { get; set; }

        public string ForumId { get; set; }

        public string ThreadId { get; set; }

        public string CommentId { get; set; }

        // Vote events only.
        public string VoterUserId { get; set; }

        /// <summary>
        /// Vote: author of the voted comment. Reply: author of the parent comment (best-effort —
        /// null when the parent predates the window). Null for top-level comments.
        /// </summary>
        public string RecipientUserId { get; set; }

        /// <summary>+1 (up) or -1 (down). Null for comment/reply events. Retractions are never emitted.</summary>
        public int? Vote { get; set; }

        // Comment and reply events.
        public string AuthorUserId { get; set; }
        public string AuthorDisplayName { get; set; }

        /// <summary>Reply events only: the comment this one replies to. Null for comments and votes.</summary>
        public string ParentCommentId { get; set; }
    }

    /// <summary>
    /// A trailing window of vote, comment, and reply activity, merged into one time-ordered stream so
    /// a UI can scrub elapsed time with a single slider.
    /// </summary>
    public class VoteTimeline
    {
        public string ForumId { get; set; }

        public DateTime From { get; set; }

        public DateTime To { get; set; }

        public int TotalVotes { get; set; }

        public int TotalComments { get; set; }

        public int TotalReplies { get; set; }

        /// <summary>All events ascending by <see cref="VoteTimelineEvent.Time"/>.</summary>
        public List<VoteTimelineEvent> Events { get; set; } = new();
    }
}
