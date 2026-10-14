using System;
using System.Collections.Generic;

namespace SpectBackend.Entities.Mongo
{
    /// <summary>
    /// A single thing that happened on the timeline — either a vote being cast or a comment coming in —
    /// carrying the <c>time</c> it occurred so a client can replay the window along a slider.
    /// </summary>
    public class VoteTimelineEvent
    {
        /// <summary>"vote" or "comment".</summary>
        public string Type { get; set; }

        public DateTime Time { get; set; }

        public string ForumId { get; set; }

        public string ThreadId { get; set; }

        public string CommentId { get; set; }

        // Vote events only.
        public string VoterUserId { get; set; }
        public string RecipientUserId { get; set; }

        /// <summary>+1 (up) or -1 (down). Null for comment events. Retractions are never emitted.</summary>
        public int? Vote { get; set; }

        // Comment events only.
        public string AuthorUserId { get; set; }
        public string AuthorDisplayName { get; set; }
    }

    /// <summary>
    /// A trailing window of vote and comment activity, merged into one time-ordered stream so a UI
    /// can scrub elapsed time with a single slider.
    /// </summary>
    public class VoteTimeline
    {
        public string ForumId { get; set; }

        public DateTime From { get; set; }

        public DateTime To { get; set; }

        public int TotalVotes { get; set; }

        public int TotalComments { get; set; }

        /// <summary>All events ascending by <see cref="VoteTimelineEvent.Time"/>.</summary>
        public List<VoteTimelineEvent> Events { get; set; } = new();
    }
}
