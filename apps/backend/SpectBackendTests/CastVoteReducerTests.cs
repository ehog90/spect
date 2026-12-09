using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using MongoDB.Driver;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Extensions;
using SpectBackend.Utils;
using Xunit;

namespace SpectBackendTests
{
    public class CastVoteReducerTests
    {
        private static readonly DateTimeOffset From = new(2026, 11, 30, 7, 30, 0, TimeSpan.Zero);
        private static readonly DateTimeOffset To = From.AddHours(5);

        private sealed class FakeCursor : IAsyncCursor<CastVote>
        {
            private readonly Queue<IEnumerable<CastVote>> _batches;

            public FakeCursor(params IEnumerable<CastVote>[] batches) =>
                _batches = new Queue<IEnumerable<CastVote>>(batches);

            public IEnumerable<CastVote> Current { get; private set; }

            public bool MoveNext(CancellationToken cancellationToken = default)
            {
                if (_batches.Count == 0) return false;
                Current = _batches.Dequeue();
                return true;
            }

            public Task<bool> MoveNextAsync(CancellationToken cancellationToken = default) =>
                Task.FromResult(MoveNext(cancellationToken));

            public void Dispose()
            {
            }
        }

        private static CastVote Vote(string id, int minutesAfterFrom, string author, bool up, string forum = "f1",
            string thread = "t1") => new()
        {
            CommentId = id,
            Time = From.AddMinutes(minutesAfterFrom).UtcDateTime,
            AuthorUserId = author,
            AuthorDisplayName = author + "-name",
            ForumId = forum,
            ThreadId = thread,
            ThreadName = thread + "-title",
            Up = up
        };

        [Fact]
        public async Task ReducesEveryBatchOfTheCursor()
        {
            // Newest first, as the cursor sorts it.
            var cursor = new FakeCursor(
                [Vote("c5", 280, "a", up: true), Vote("c4", 200, "b", up: false, forum: "f2", thread: "t2")],
                [Vote("c3", 100, "a", up: true), Vote("c2", 40, "a", up: false), Vote("c1", 0, "c", up: true)]);

            var result = (await Task.FromResult<IAsyncCursor<CastVote>>(cursor)
                    .ReduceAsync(new CastVoteReducer(From, To, commentLimit: 3), (r, v) => r.Add(v)))
                .Build("voter", "all");

            Assert.Equal(3, result.Upvotes);
            Assert.Equal(2, result.Downvotes);
            Assert.Equal(3, result.AuthorCount);
            Assert.Equal("a", result.Authors[0].AuthorUserId);
            Assert.Equal((2, 1), (result.Authors[0].Upvotes, result.Authors[0].Downvotes));
            Assert.Equal(["f1", "f2"], result.Forums.Select(f => f.ForumId));
            Assert.Equal("t1-title", result.Threads[0].ThreadName);

            Assert.Equal(["c5", "c4", "c3"], result.Comments.Select(c => c.CommentId));
            Assert.Equal("down", result.Comments[1].Vote);
            Assert.True(result.CommentsTruncated);
        }

        [Fact]
        public void BuildsAGaplessHourlyTimelineForShortWindows()
        {
            var reducer = new CastVoteReducer(From, To, 10)
                .Add(Vote("c2", 60, "a", up: false))
                .Add(Vote("c1", 0, "a", up: true));
            var result = reducer.Build("voter", "all");

            Assert.Equal(1, result.BucketHours);
            // 07:00 .. 12:00 → six hourly buckets starting at the floored hour.
            Assert.Equal(6, result.Timeline.Count);
            Assert.Equal(new DateTimeOffset(2026, 11, 30, 7, 0, 0, TimeSpan.Zero), result.Timeline[0].Start);
            Assert.Equal(1, result.Timeline[0].Upvotes);
            Assert.Equal(1, result.Timeline[1].Downvotes);
            Assert.Equal(2, result.Timeline.Sum(b => b.Upvotes + b.Downvotes));
            Assert.False(result.CommentsTruncated);
        }

        [Fact]
        public void UsesDailyBucketsForLongWindows()
        {
            var result = new CastVoteReducer(From, From.AddDays(5), 10).Build("voter", "up");

            Assert.Equal(24, result.BucketHours);
            Assert.Equal(6, result.Timeline.Count);
            Assert.Equal(new DateTimeOffset(2026, 11, 30, 0, 0, 0, TimeSpan.Zero), result.Timeline[0].Start);
            Assert.Empty(result.Comments);
            Assert.Equal("up", result.Vote);
        }
    }
}
