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

        private readonly VoteBuckets _window;
        private readonly int _commentLimit;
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
            _window = new VoteBuckets(from, to);
            _commentLimit = Math.Max(0, commentLimit);
            _buckets = Enumerable.Range(0, _window.Count).Select(_ => new Counter()).ToArray();
        }

        public int BucketHours => _window.Hours;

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

            _buckets[_window.IndexOf(vote.Time)].Add(vote.Up);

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
            new(userId, _window.From, _window.To, voteFilter, _upvotes, _downvotes, _authors.Count,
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
                    .Select((bucket, i) => new VoteBucket(_window.StartOf(i), bucket.Up, bucket.Down))
                    .ToList(),
                _comments,
                _truncated);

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
