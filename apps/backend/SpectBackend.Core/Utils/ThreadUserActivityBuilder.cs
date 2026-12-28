using System;
using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Utils
{
    public static class ThreadUserActivityBuilder
    {
        private const int MaxPartners = 50;

        /// <summary>
        /// Aggregates a thread's comments and timed votes per user, most active first. Comments are bucketed by
        /// post time, votes by ingestion time. Reactions to oneself are counted but don't make a partner.
        /// </summary>
        public static ThreadUserActivity Build(IReadOnlyCollection<Comment> comments,
            IEnumerable<TimestampedVote> votes, int bucketMinutes = ThreadStatBucket.BucketMinutes)
        {
            var users = new Dictionary<string, Tally>();

            Tally Of(string userId)
            {
                if (!users.TryGetValue(userId, out var tally)) users[userId] = tally = new Tally(userId, bucketMinutes);
                return tally;
            }

            var authors = new Dictionary<string, string>();
            foreach (var comment in comments)
            {
                var id = comment.CommentBody?.DisqusId;
                var userId = comment.CommentBody?.Author?.UserId;
                if (id != null && !string.IsNullOrEmpty(userId)) authors[id] = userId;
            }

            foreach (var comment in comments)
            {
                var author = comment.CommentBody?.Author;
                if (string.IsNullOrEmpty(author?.UserId)) continue;

                var user = Of(author.UserId);
                user.DisplayName ??= author.DisplayName;
                user.UserName ??= author.UserName;
                user.Bucket(comment.CommentBody.Time).Comments++;

                if (string.IsNullOrEmpty(comment.ParentCommentId)) continue;
                user.Replies++;
                if (!authors.TryGetValue(comment.ParentCommentId, out var parentId) || parentId == author.UserId)
                    continue;
                user.Partner(parentId).Replies++;
                Of(parentId).ReceivedReplies++;
            }

            foreach (var vote in votes)
            {
                var voterId = vote.Id?.VoterUserId;
                if (string.IsNullOrEmpty(voterId) || (vote.Vote != 1 && vote.Vote != -1)) continue;

                var up = vote.Vote == 1;
                var voter = Of(voterId);
                var bucket = voter.Bucket(vote.Time);
                if (up) bucket.Upvotes++;
                else bucket.Downvotes++;

                var recipientId = vote.RecipientUserId;
                if (string.IsNullOrEmpty(recipientId)) continue;
                var recipient = Of(recipientId);
                if (up) recipient.ReceivedUpvotes++;
                else recipient.ReceivedDownvotes++;

                if (recipientId == voterId) continue;
                if (up) voter.Partner(recipientId).Upvotes++;
                else voter.Partner(recipientId).Downvotes++;
            }

            return new ThreadUserActivity(users.Values
                // A recipient whose comment is missing has nothing of their own to show.
                .Where(u => u.Buckets.Count > 0)
                .OrderByDescending(u => u.Total)
                .ThenBy(u => u.UserId, StringComparer.Ordinal)
                .Select(u => u.ToUser())
                .ToList());
        }

        private class Counts
        {
            public int Comments;
            public int Upvotes;
            public int Downvotes;
            public int Replies;
            public int Total => Comments + Replies + Upvotes + Downvotes;
        }

        private class Tally
        {
            private readonly string _userId;
            private readonly int _bucketMinutes;
            private readonly Dictionary<string, Counts> _partners = new();

            public Tally(string userId, int bucketMinutes)
            {
                _userId = userId;
                _bucketMinutes = bucketMinutes;
            }

            public string UserId => _userId;
            public string DisplayName;
            public string UserName;
            public int Replies;
            public int ReceivedReplies;
            public int ReceivedUpvotes;
            public int ReceivedDownvotes;
            public SortedDictionary<DateTime, Counts> Buckets { get; } = new();

            public int Total => Buckets.Values.Sum(b => b.Total);

            public Counts Bucket(DateTime time)
            {
                var key = ThreadStatBucket.BucketStart(time, _bucketMinutes);
                if (!Buckets.TryGetValue(key, out var counts)) Buckets[key] = counts = new Counts();
                return counts;
            }

            public Counts Partner(string userId)
            {
                if (!_partners.TryGetValue(userId, out var counts)) _partners[userId] = counts = new Counts();
                return counts;
            }

            public ThreadUser ToUser() => new()
            {
                UserId = _userId,
                DisplayName = DisplayName,
                UserName = UserName,
                Replies = Replies,
                ReceivedReplies = ReceivedReplies,
                ReceivedUpvotes = ReceivedUpvotes,
                ReceivedDownvotes = ReceivedDownvotes,
                Buckets = Buckets
                    .Select(b => new ThreadUserBucket(b.Key, b.Value.Comments, b.Value.Upvotes, b.Value.Downvotes))
                    .ToList(),
                Partners = _partners
                    .OrderByDescending(p => p.Value.Total)
                    .ThenBy(p => p.Key, StringComparer.Ordinal)
                    // Reply partners are never cut: a missing one would read as "these two never talked".
                    .Where((p, rank) => rank < MaxPartners || p.Value.Replies > 0)
                    .Select(p => new ThreadUserPartner(p.Key, p.Value.Replies, p.Value.Upvotes, p.Value.Downvotes))
                    .ToList()
            };
        }
    }
}
