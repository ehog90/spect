using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using MongoDB.Driver;
using Moq;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;
using Xunit;

namespace SpectBackendTests
{
    public class ReceivedVoteReducerTests
    {
        private static readonly DateTimeOffset From = new(2026, 11, 30, 7, 30, 0, TimeSpan.Zero);
        private static readonly DateTimeOffset To = From.AddHours(5);

        private static ReceivedVoteComment Comment(string id, int minutesAfterFrom, string[] up, string[] down,
            string forum = "f1", string thread = "t1") => new()
        {
            CommentId = id,
            Time = From.AddMinutes(minutesAfterFrom).UtcDateTime,
            ForumId = forum,
            ThreadId = thread,
            ThreadName = thread + "-title",
            Upvoters = up.ToList(),
            Downvoters = down.ToList()
        };

        private static CastVote Cast(string author, int minutesAfterFrom, bool up) => new()
        {
            CommentId = "x" + minutesAfterFrom,
            Time = From.AddMinutes(minutesAfterFrom).UtcDateTime,
            AuthorUserId = author,
            Up = up
        };

        [Fact]
        public void CountsTheVotersOfEveryComment()
        {
            // Newest first, as the cursor sorts it.
            var result = new ReceivedVoteReducer(From, To, commentLimit: 2)
                .Add(Comment("c3", 280, ["a", "b"], ["c"]))
                .Add(Comment("c2", 200, [], ["c", "c"], forum: "f2", thread: "t2"))
                .Add(Comment("c1", 0, ["a", ""], []))
                .Build("author", "all");

            Assert.Equal(3, result.Upvotes);
            Assert.Equal(2, result.Downvotes);
            Assert.Equal(3, result.CommentCount);
            Assert.Equal(3, result.VoterCount);
            Assert.Equal(["a", "c", "b"], result.Voters.Select(v => v.VoterUserId));
            Assert.Equal((2, 0), (result.Voters[0].Upvotes, result.Voters[0].Downvotes));
            Assert.Equal((0, 2), (result.Voters[1].Upvotes, result.Voters[1].Downvotes));
            Assert.Equal(["f1", "f2"], result.Forums.Select(f => f.ForumId));
            Assert.Equal("t1-title", result.Threads[0].ThreadName);
            Assert.Equal(5, result.Timeline.Sum(b => b.Upvotes + b.Downvotes));

            Assert.Equal(["c3", "c2"], result.Comments.Select(c => c.CommentId));
            Assert.Equal((2, 1), (result.Comments[0].Upvotes, result.Comments[0].Downvotes));
            Assert.True(result.CommentsTruncated);
        }

        [Fact]
        public void SkipsCommentsWithoutCountedVotes()
        {
            var result = new ReceivedVoteReducer(From, To, 10)
                .Add(Comment("c1", 0, [], []))
                .Build("author", "up");

            Assert.Equal(0, result.CommentCount);
            Assert.Empty(result.Comments);
            Assert.Equal(6, result.Timeline.Count);
        }

        [Fact]
        public void BalancesGivenAndReceivedPerPartner()
        {
            var reducer = new VoteBalanceReducer(From, To);
            reducer.Given.Add(Cast("a", 10, up: true)).Add(Cast("a", 70, up: false)).Add(Cast("b", 20, up: true));
            reducer.Received.Add(Comment("c1", 0, ["a", "c"], ["b"]));
            var result = reducer.Build("me", "all");

            Assert.Equal((2, 1, 2), (result.Given.Upvotes, result.Given.Downvotes, result.Given.UserCount));
            Assert.Equal((2, 1, 3), (result.Received.Upvotes, result.Received.Downvotes, result.Received.UserCount));
            Assert.Equal(3, result.PartnerCount);
            Assert.Equal(["a", "b", "c"], result.Partners.Select(p => p.UserId));
            Assert.Equal((1, 1, 1, 0), (result.Partners[0].GivenUpvotes, result.Partners[0].GivenDownvotes,
                result.Partners[0].ReceivedUpvotes, result.Partners[0].ReceivedDownvotes));
            Assert.Equal(2, result.Timeline[0].GivenUpvotes);
            Assert.Equal(2, result.Timeline[0].ReceivedUpvotes);
            Assert.Equal(1, result.Timeline[1].GivenDownvotes);
        }

        [Fact]
        public async Task ReducesBothCursorsOfTheBalance()
        {
            var dao = new Mock<IMongoDao>();
            dao.Setup(d => d.GetVotesCastByUserCursorAsync("me", It.IsAny<DateTime>(), It.IsAny<DateTime>(), null,
                    default))
                .ReturnsAsync(Cursor([Cast("a", 10, up: true)], [Cast("b", 20, up: false)]));
            dao.Setup(d => d.GetVotesReceivedByUserCursorAsync("me", It.IsAny<DateTime>(), It.IsAny<DateTime>(), null,
                    default))
                .ReturnsAsync(Cursor([Comment("c1", 0, ["a"], [])]));

            var result = await dao.Object.GetUserVoteBalanceAsync("me", From, To, null);

            Assert.Equal((1, 1), (result.Given.Upvotes, result.Given.Downvotes));
            Assert.Equal(1, result.Received.Upvotes);
            Assert.Equal("a", result.Partners[0].UserId);
        }

        private static IAsyncCursor<T> Cursor<T>(params IEnumerable<T>[] batches)
        {
            var queue = new Queue<IEnumerable<T>>(batches);
            var cursor = new Mock<IAsyncCursor<T>>();
            cursor.Setup(c => c.MoveNextAsync(It.IsAny<System.Threading.CancellationToken>()))
                .ReturnsAsync(() => queue.Count > 0);
            cursor.SetupGet(c => c.Current).Returns(() => queue.Dequeue());
            return cursor.Object;
        }
    }
}
