using System;
using System.Collections.Generic;

namespace SpectBackend.Entities.Intermediate
{
    /// <summary>What each user did in one thread.</summary>
    public record ThreadUserActivity(List<ThreadUser> Users);

    /// <summary>
    /// One user who commented or voted in a thread. <see cref="DisplayName"/> and <see cref="UserName"/> come
    /// from their comments, so they are null for users who only voted.
    /// </summary>
    public class ThreadUser
    {
        public string UserId { get; set; }
        public string DisplayName { get; set; }
        public string UserName { get; set; }

        /// <summary>How many of the user's comments answer another comment.</summary>
        public int Replies { get; set; }

        public int ReceivedReplies { get; set; }
        public int ReceivedUpvotes { get; set; }
        public int ReceivedDownvotes { get; set; }

        /// <summary>10-minute (or the requested width) buckets with activity, oldest first.</summary>
        public List<ThreadUserBucket> Buckets { get; set; }

        /// <summary>The users this one replied to or voted on the most.</summary>
        public List<ThreadUserPartner> Partners { get; set; }
    }

    /// <summary>Comments written and votes cast by a user in one time window.</summary>
    public record ThreadUserBucket(DateTime Bucket, int Comments, int Upvotes, int Downvotes);

    /// <summary>A user's replies to and votes on another user's comments.</summary>
    public record ThreadUserPartner(string UserId, int Replies, int Upvotes, int Downvotes);
}
