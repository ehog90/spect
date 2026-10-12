namespace SpectBackend.Entities.Mongo
{
    /// <summary>
    /// Aggregated vote counts for a single user over a trailing time window.
    /// "Received" counts votes cast on comments the user authored; "Given" counts
    /// votes the user cast on any comment.
    /// </summary>
    public class UserVoteSummary
    {
        public string UserId { get; set; }

        public int DaysBack { get; set; }

        public int ReceivedUpvotes { get; set; }

        public int ReceivedDownvotes { get; set; }

        public int GivenUpvotes { get; set; }

        public int GivenDownvotes { get; set; }
    }
}
