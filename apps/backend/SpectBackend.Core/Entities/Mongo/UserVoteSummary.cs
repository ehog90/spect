using System.Collections.Generic;

namespace SpectBackend.Entities.Mongo
{
    /// <summary>
    /// Aggregated vote counts for a single user over a trailing time window.
    /// "Received" counts votes cast on comments the user authored; "Given" counts
    /// votes the user cast on any comment.
    ///
    /// The *ByUser maps give the per-counterparty breakdown (userId → count) that a
    /// Sankey chart consumes directly: received maps are keyed by the voter, given
    /// maps by the author voted on. Each map's values sum to the matching total above.
    /// </summary>
    public class UserVoteSummary
    {
        public string UserId { get; set; }

        public int DaysBack { get; set; }

        public int ReceivedUpvotes { get; set; }

        public int ReceivedDownvotes { get; set; }

        public int GivenUpvotes { get; set; }

        public int GivenDownvotes { get; set; }

        /// <summary>Voter userId → number of this user's comments that voter upvoted.</summary>
        public Dictionary<string, int> ReceivedUpvotesByUser { get; set; } = new();

        /// <summary>Voter userId → number of this user's comments that voter downvoted.</summary>
        public Dictionary<string, int> ReceivedDownvotesByUser { get; set; } = new();

        /// <summary>Author userId → number of their comments this user upvoted.</summary>
        public Dictionary<string, int> GivenUpvotesByUser { get; set; } = new();

        /// <summary>Author userId → number of their comments this user downvoted.</summary>
        public Dictionary<string, int> GivenDownvotesByUser { get; set; } = new();
    }
}
