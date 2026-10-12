using System.Collections.Generic;

namespace SpectBackend.Entities.Mongo
{
    /// <summary>
    /// Every vote relation between users within a single forum over a trailing time window.
    /// A relation is directed voter → author: the user who cast the vote → the author whose
    /// comment was voted on. Keyed maps are Sankey-ready — outer key is the voter (link source),
    /// inner key is the author (link target), value is the number of that author's comments the
    /// voter up/down-voted in the window.
    /// </summary>
    public class ForumVoteRelations
    {
        public string ForumId { get; set; }

        public int DaysBack { get; set; }

        public int TotalUpvotes { get; set; }

        public int TotalDownvotes { get; set; }

        /// <summary>Voter userId → (author userId → number of that author's comments the voter upvoted).</summary>
        public Dictionary<string, Dictionary<string, int>> UpvotesByVoter { get; set; } = new();

        /// <summary>Voter userId → (author userId → number of that author's comments the voter downvoted).</summary>
        public Dictionary<string, Dictionary<string, int>> DownvotesByVoter { get; set; } = new();
    }
}
