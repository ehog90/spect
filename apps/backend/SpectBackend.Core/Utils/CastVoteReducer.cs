using System;
using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Utils
{
    /// <summary>
    /// The state of the reduce over the <see cref="CastVote"/> cursor: every vote is folded in once, in the order the
    /// cursor gives them (newest comment first), so only the counters and the first <c>commentLimit</c> comments are
    /// kept in memory, however many votes the window holds.
    /// </summary>
    public sealed class CastVoteReducer
    {
        public const int MaxAuthors = 20;
        public const int MaxThreads = 10;

        private readonly DateTimeOffset _from;
        private readonly DateTimeOffset _to;
        private readonly int _commentLimit;
        private readonly DateTimeOffset _firstBucket;
        private readonly Counter[] _buckets;
        private readonly Dictionary<string, AuthorCounter> _authors = new(StringComparer.Ordinal);
        private readonly Dictionary<string, Counter> _forums = new(StringComparer.Ordinal);
        private readonly Dictionary<string, ThreadCounter> _threads = new(StringComparer.Ordinal);
        private readonly List<VotedComment> _comments = new();
        private int _upvotes;
        private int _downvotes;
        private bool _truncated;

        public CastVoteReducer(DateTimeOffset from, DateTimeOffset to, int commentLimit)
        {
            if (from >= to) throw new ArgumentException("from must be earlier than to.");
            _from = from.ToUniversalTime();
            _to = to.ToUniversalTime();
            _commentLimit = Math.Max(0, commentLimit);
            BucketHours = _to - _from <= TimeSpan.FromHours(48) ? 1 : 24;
            _firstBucket = Floor(_from);
            var count = (int) Math.Ceiling((_to - _firstBucket).TotalHours / BucketHours);
            _buckets = Enumerable.Range(0, Math.Max(1, count)).Select(_ => new Counter()).ToArray();
        }

        public int BucketHours { get; }

        /// <summary>Folds one vote in. Returns the reducer itself, so it can be the accumulator of a reduce.</summary>
        public CastVoteReducer Add(CastVote vote)
        {
            if (vote == null) return this;

            if (vote.Up) _upvotes++;
            else _downvotes++;

            var authorId = vote.AuthorUserId ?? string.Empty;
            if (!_authors.TryGetValue(authorId, out var author))
            {
                // The cursor is newest first, so the first name seen is the newest one.
                _authors[authorId] = author = new AuthorCounter(vote.AuthorDisplayName);
            }

            author.Add(vote.Up);
            Get(_forums, vote.ForumId ?? string.Empty).Add(vote.Up);
            var threadId = vote.ThreadId ?? string.Empty;
            if (!_threads.TryGetValue(threadId, out var thread))
            {
                _threads[threadId] = thread = new ThreadCounter(vote.ThreadName, vote.ThreadLink, vote.ForumId);
            }

            thread.Add(vote.Up);

            var time = new DateTimeOffset(DateTime.SpecifyKind(vote.Time, DateTimeKind.Utc));
            var index = (int) Math.Floor((time - _firstBucket).TotalHours / BucketHours);
            _buckets[Math.Clamp(index, 0, _buckets.Length - 1)].Add(vote.Up);

            if (_comments.Count < _commentLimit)
            {
                _comments.Add(new VotedComment(vote.CommentId, vote.Up ? "up" : "down", vote.Time, vote.ForumId,
                    vote.ThreadId, vote.AuthorUserId));
            }
            else
            {
                _truncated = true;
            }

            return this;
        }

        public UserVotesCast Build(string userId, string voteFilter) =>
            new(userId, _from, _to, voteFilter, _upvotes, _downvotes, _authors.Count,
                _authors
                    .OrderByDescending(pair => pair.Value.Total)
                    .ThenByDescending(pair => pair.Value.Up)
                    .ThenBy(pair => pair.Key, StringComparer.Ordinal)
                    .Take(MaxAuthors)
                    .Select(pair => new VotedAuthor(pair.Key, pair.Value.Name, pair.Value.Up, pair.Value.Down))
                    .ToList(),
                _forums
                    .OrderByDescending(pair => pair.Value.Total)
                    .ThenBy(pair => pair.Key, StringComparer.Ordinal)
                    .Select(pair => new VotedForum(pair.Key, pair.Value.Up, pair.Value.Down))
                    .ToList(),
                _threads
                    .OrderByDescending(pair => pair.Value.Total)
                    .ThenBy(pair => pair.Key, StringComparer.Ordinal)
                    .Take(MaxThreads)
                    .Select(pair => new VotedThread(pair.Key, pair.Value.Name, pair.Value.Link, pair.Value.ForumId,
                        pair.Value.Up, pair.Value.Down))
                    .ToList(),
                BucketHours,
                _buckets
                    .Select((bucket, i) => new VoteBucket(_firstBucket.AddHours((double) i * BucketHours), bucket.Up,
                        bucket.Down))
                    .ToList(),
                _comments,
                _truncated);

        private DateTimeOffset Floor(DateTimeOffset time) => BucketHours == 1
            ? new DateTimeOffset(time.Year, time.Month, time.Day, time.Hour, 0, 0, TimeSpan.Zero)
            : new DateTimeOffset(time.Year, time.Month, time.Day, 0, 0, 0, TimeSpan.Zero);

        private static Counter Get(Dictionary<string, Counter> counters, string key)
        {
            if (!counters.TryGetValue(key, out var counter))
            {
                counters[key] = counter = new Counter();
            }

            return counter;
        }

        private class Counter
        {
            public int Up { get; private set; }
            public int Down { get; private set; }
            public int Total => Up + Down;

            public void Add(bool up)
            {
                if (up) Up++;
                else Down++;
            }
        }

        private sealed class AuthorCounter(string name) : Counter
        {
            public string Name { get; } = name;
        }

        private sealed class ThreadCounter(string name, string link, string forumId) : Counter
        {
            public string Name { get; } = name;
            public string Link { get; } = link;
            public string ForumId { get; } = forumId;
        }
    }
}
