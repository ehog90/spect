using System;
using System.Linq;
using SpectBackend.Entities.Mongo;
using SpectBackend.Utils;
using Xunit;

namespace SpectBackendTests
{
    public class ThreadUserActivityBuilderTests
    {
        private static readonly DateTime Noon = new(2026, 1, 1, 12, 0, 0, DateTimeKind.Utc);

        private static Comment Comment(string id, string userId, int minute, string parent = null) => new()
        {
            ParentCommentId = parent,
            CommentBody = new CommentBody
            {
                DisqusId = id,
                Time = Noon.AddMinutes(minute),
                Author = new AuthorBody { UserId = userId, DisplayName = userId.ToUpperInvariant() }
            }
        };

        private static TimestampedVote Vote(string voter, string recipient, int value, int minute) => new()
        {
            Id = new TimestampedVoteKey { CommentId = "c", VoterUserId = voter },
            RecipientUserId = recipient,
            Vote = value,
            Time = Noon.AddMinutes(minute)
        };

        [Fact]
        public void Build_BucketsCommentsAndCastVotesPerUser_MostActiveFirst()
        {
            var result = ThreadUserActivityBuilder.Build(
                new[] { Comment("1", "a", 1), Comment("2", "a", 9), Comment("3", "a", 11) },
                new[] { Vote("b", "a", 1, 2), Vote("b", "a", -1, 3) });

            Assert.Equal(new[] { "a", "b" }, result.Users.Select(u => u.UserId));
            var a = result.Users[0];
            Assert.Equal(new[] { 2, 1 }, a.Buckets.Select(x => x.Comments));
            Assert.Equal(new[] { Noon, Noon.AddMinutes(10) }, a.Buckets.Select(x => x.Bucket));
            Assert.Equal(1, a.ReceivedUpvotes);
            Assert.Equal(1, a.ReceivedDownvotes);
            var voter = result.Users[1];
            Assert.Null(voter.DisplayName);
            Assert.Equal((1, 1), (voter.Buckets.Single().Upvotes, voter.Buckets.Single().Downvotes));
        }

        [Fact]
        public void Build_RepliesAndVotes_BecomePartnersButNotWithOneself()
        {
            var result = ThreadUserActivityBuilder.Build(
                new[] { Comment("1", "a", 0), Comment("2", "b", 1, "1"), Comment("3", "a", 2, "1") },
                new[] { Vote("b", "a", 1, 3), Vote("a", "a", 1, 3) });

            var a = result.Users.Single(u => u.UserId == "a");
            var b = result.Users.Single(u => u.UserId == "b");
            Assert.Empty(a.Partners);
            Assert.Equal(1, a.Replies);
            Assert.Equal(1, a.ReceivedReplies);
            var partner = b.Partners.Single();
            Assert.Equal(("a", 1, 1, 0), (partner.UserId, partner.Replies, partner.Upvotes, partner.Downvotes));
        }

        [Fact]
        public void Build_ManyPartners_KeepsEveryReplyPartner()
        {
            var votes = Enumerable.Range(0, 60)
                .SelectMany(i => new[] { Vote("a", $"v{i:00}", 1, 0), Vote("a", $"v{i:00}", 1, 0) });
            var result = ThreadUserActivityBuilder.Build(
                new[] { Comment("1", "b", 0), Comment("2", "a", 1, "1") }, votes);

            var partners = result.Users.Single(u => u.UserId == "a").Partners;
            Assert.Equal(51, partners.Count);
            Assert.Equal(1, partners.Single(p => p.UserId == "b").Replies);
        }

        [Fact]
        public void StatPoints_AreCountedAtTheRequestedWidth()
        {
            var points = ThreadStatPoint.From(
                new[] { Comment("1", "a", 0), Comment("2", "a", 1), Comment("3", "a", 7) },
                new[] { Vote("b", "a", -1, 1) }, 1);

            Assert.Equal(new[] { Noon, Noon.AddMinutes(1), Noon.AddMinutes(7) }, points.Select(p => p.Bucket));
            Assert.Equal((1, 1), (points[1].Comments, points[1].Votes));
        }

        [Fact]
        public void Build_RecipientWithoutOwnActivity_IsNotListed()
        {
            var result = ThreadUserActivityBuilder.Build(Array.Empty<Comment>(), new[] { Vote("b", "gone", 1, 0) });

            Assert.Equal("b", result.Users.Single().UserId);
        }
    }
}
