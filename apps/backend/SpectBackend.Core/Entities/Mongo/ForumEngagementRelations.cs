using System;
using System.Collections.Generic;

namespace SpectBackend.Entities.Mongo
{
    /// <summary>
    /// All engagement relations between users within a single forum over a trailing time window.
    /// Every relation is directed actor → recipient and keyed for a Sankey / graph: the outer key is
    /// the acting user (link source), the inner key is the user acted on (link target), the value is
    /// the count in the window.
    ///
    /// - Vote relations: voter → author of the comment voted on (<see cref="UpvotesByVoter"/> / <see cref="DownvotesByVoter"/>).
    /// - Reply relations: replier → author of the comment replied to, resolved via each reply's parent
    ///   commentId (<see cref="RepliesByReplier"/>).
    /// </summary>
    public class ForumEngagementRelations
    {
        public string ForumId { get; set; }

        public int DaysBack { get; set; }

        public int TotalUpvotes { get; set; }

        public int TotalDownvotes { get; set; }

        public int TotalReplies { get; set; }

        /// <summary>Voter userId → (author userId → number of that author's comments the voter upvoted).</summary>
        public Dictionary<string, Dictionary<string, int>> UpvotesByVoter { get; set; } = new();

        /// <summary>Voter userId → (author userId → number of that author's comments the voter downvoted).</summary>
        public Dictionary<string, Dictionary<string, int>> DownvotesByVoter { get; set; } = new();

        /// <summary>Replier userId → (parent-comment author userId → number of replies the replier sent them).</summary>
        public Dictionary<string, Dictionary<string, int>> RepliesByReplier { get; set; } = new();

        /// <summary>Comments and their votes per hour of comment post time, oldest first; empty hours omitted.</summary>
        public List<EngagementBucket> Activity { get; set; } = new();

        /// <summary>Author userId → number of comments the author posted in the window.</summary>
        public Dictionary<string, int> CommentsByUser { get; set; } = new();
    }

    public class EngagementBucket
    {
        /// <summary>Start of the hour (UTC).</summary>
        public DateTime Bucket { get; set; }

        public int Comments { get; set; }

        public int Upvotes { get; set; }

        public int Downvotes { get; set; }
    }
}
