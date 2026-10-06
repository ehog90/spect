namespace SpectBackend.Entities.Disqus
{
    public class DisqusVote
    {
        public string CommentId { get; set; }

        public string ForumId { get; set; }

        public string VoteId { get; set; }

        public string ThreadId { get; set; }

        public int Vote { get; set; }

        public int VotePrev { get; set; }

        public string RecipientUserId { get; set; }

        public string VoterUserId { get; set; }
    }
}