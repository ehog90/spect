using System;

namespace SpectBackend.Entities.Disqus
{
    public class DisqusDetailedUser
    {
        public double Reputation { get; set; }

        public string ReputationLabel { get; set; }

        public string Username { get; set; }

        public string Name { get; set; }

        public string About { get; set; }

        public DateTime JoinedAt { get; set; }

        public int NumPosts { get; set; }

        public int NumLikesReceived { get; set; }

        public string Id { get; set; }
    }
}