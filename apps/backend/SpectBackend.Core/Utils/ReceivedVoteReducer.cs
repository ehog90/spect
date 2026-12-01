using System;
using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Utils
{
    /// <summary>
    /// The state of the reduce over the <see cref="ReceivedVoteComment"/> cursor (a user's own comments, newest
    /// first): every comment is folded in once, so only the counters and the first <c>commentLimit</c> comments are
    /// kept in memory. The counterpart of <see cref="CastVoteReducer"/> for the votes a user received.
    /// </summary>
    public sealed class ReceivedVoteReducer
    {
        public const int MaxVoters = 20;
        public const int MaxThreads = 10;

        private readonly VoteBuckets _window;
        private readonly int _commentLimit;
        private readonly Tally[] _buckets;
        private readonly Dictionary<string, Tally> _voters = new(StringComparer.Ordinal);
        private readonly Dictionary<string, Tally> _forums = new(StringComparer.Ordinal);
        private readonly Dictionary<string, ThreadTally> _threads = new(StringComparer.Ordinal);
        private readonly List<ReceivedVotedComment> _comments = new();
        private int _commentCount;
        private bool _truncated;

        public ReceivedVoteReducer(DateTimeOffset from, DateTimeOffset to, int commentLimit)
        {
            _window = new VoteBuckets(from, to);
            _commentLimit = Math.Max(0, commentLimit);
            _buckets = Enumerable.Range(0, _window.Count).Select(_ => new Tally()).ToArray();
        }

        public int BucketHours => _window.Hours;

        /// <summary>Folds one comment in. Returns the reducer itself, so it can be the accumulator of a reduce.</summary>
        public ReceivedVoteReducer Add(ReceivedVoteComment comment)
        {
            if (comment == null) return this;

            var up = Count(comment.Upvoters, true);
            var down = Count(comment.Downvoters, false);
            if (up + down == 0) return this;

            _commentCount++;
            Tally.Get(_forums, comment.ForumId ?? string.Empty).Add(up, down);
            var threadId = comment.ThreadId ?? string.Empty;
            if (!_threads.TryGetValue(threadId, out var thread))
            {
                _threads[threadId] = thread = new ThreadTally(comment.ThreadName, comment.ThreadLink, comment.ForumId);
            }

            thread.Add(up, down);
            _buckets[_window.IndexOf(comment.Time)].Add(up, down);

            if (_comments.Count < _commentLimit)
            {
                _comments.Add(new ReceivedVotedComment(comment.CommentId, comment.Time, comment.ForumId,
                    comment.ThreadId, up, down));
            }
            else
            {
                _truncated = true;
            }

            return this;
        }

        // Counts the voters of one direction (each voter once per comment) and credits them.
        private int Count(List<string> voters, bool up)
        {
            if (voters == null) return 0;
            var count = 0;
            foreach (var voter in voters.Where(v => !string.IsNullOrEmpty(v)).Distinct(StringComparer.Ordinal))
            {
                Tally.Get(_voters, voter).Add(up ? 1 : 0, up ? 0 : 1);
                count++;
            }

            return count;
        }

        public UserVotesReceived Build(string userId, string voteFilter) =>
            new(userId, _window.From, _window.To, voteFilter,
                _buckets.Sum(b => b.Up), _buckets.Sum(b => b.Down), _commentCount, _voters.Count,
                _voters
                    .OrderByDescending(pair => pair.Value.Total)
                    .ThenByDescending(pair => pair.Value.Up)
                    .ThenBy(pair => pair.Key, StringComparer.Ordinal)
                    .Take(MaxVoters)
                    .Select(pair => new Voter(pair.Key, pair.Value.Up, pair.Value.Down))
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
                _window.Hours,
                _buckets.Select((bucket, i) => new VoteBucket(_window.StartOf(i), bucket.Up, bucket.Down)).ToList(),
                _comments,
                _truncated);

        private sealed class ThreadTally(string name, string link, string forumId) : Tally
        {
            public string Name { get; } = name;
            public string Link { get; } = link;
            public string ForumId { get; } = forumId;
        }
    }

    /// <summary>
    /// Given and received votes of one user, side by side. The two directions come from two cursors that may be
    /// reduced at the same time: <see cref="Given"/> only touches given state and <see cref="Received"/> only received
    /// state, so each half needs no locking; <see cref="Build"/> merges them once both are done.
    /// </summary>
    public sealed class VoteBalanceReducer
    {
        public const int MaxPartners = 20;

        private readonly VoteBuckets _window;

        public VoteBalanceReducer(DateTimeOffset from, DateTimeOffset to)
        {
            _window = new VoteBuckets(from, to);
            Given = new Side(_window);
            Received = new Side(_window);
        }

        /// <summary>The votes the user cast; the partner is the author of the voted comment.</summary>
        public Side Given { get; }

        /// <summary>The votes the user's comments received; the partners are the voters.</summary>
        public Side Received { get; }

        public UserVoteBalance Build(string userId, string voteFilter)
        {
            var partners = Given.Partners.Keys.Union(Received.Partners.Keys, StringComparer.Ordinal)
                .Select(id => new VotePartner(id,
                    Given.Partners.GetValueOrDefault(id)?.Up ?? 0, Given.Partners.GetValueOrDefault(id)?.Down ?? 0,
                    Received.Partners.GetValueOrDefault(id)?.Up ?? 0, Received.Partners.GetValueOrDefault(id)?.Down ?? 0))
                .ToList();
            return new UserVoteBalance(userId, _window.From, _window.To, voteFilter,
                Given.Totals(), Received.Totals(), partners.Count,
                partners
                    .OrderByDescending(p => p.GivenUpvotes + p.GivenDownvotes + p.ReceivedUpvotes + p.ReceivedDownvotes)
                    .ThenByDescending(p => p.GivenUpvotes + p.ReceivedUpvotes)
                    .ThenBy(p => p.UserId, StringComparer.Ordinal)
                    .Take(MaxPartners)
                    .ToList(),
                _window.Hours,
                Enumerable.Range(0, _window.Count)
                    .Select(i => new VoteBalanceBucket(_window.StartOf(i), Given.Buckets[i].Up, Given.Buckets[i].Down,
                        Received.Buckets[i].Up, Received.Buckets[i].Down))
                    .ToList());
        }

        public sealed class Side
        {
            private readonly VoteBuckets _window;

            internal Side(VoteBuckets window)
            {
                _window = window;
                Buckets = Enumerable.Range(0, window.Count).Select(_ => new Tally()).ToArray();
            }

            internal Dictionary<string, Tally> Partners { get; } = new(StringComparer.Ordinal);
            internal Tally[] Buckets { get; }

            /// <summary>Folds one cast vote in (given side).</summary>
            public Side Add(CastVote vote)
            {
                if (vote == null) return this;
                Add(vote.AuthorUserId ?? string.Empty, vote.Up, vote.Time);
                return this;
            }

            /// <summary>Folds the voters of one of the user's comments in (received side).</summary>
            public Side Add(ReceivedVoteComment comment)
            {
                if (comment == null) return this;
                foreach (var voter in (comment.Upvoters ?? new()).Where(v => !string.IsNullOrEmpty(v))
                         .Distinct(StringComparer.Ordinal))
                {
                    Add(voter, true, comment.Time);
                }

                foreach (var voter in (comment.Downvoters ?? new()).Where(v => !string.IsNullOrEmpty(v))
                         .Distinct(StringComparer.Ordinal))
                {
                    Add(voter, false, comment.Time);
                }

                return this;
            }

            private void Add(string partner, bool up, DateTime time)
            {
                Tally.Get(Partners, partner).Add(up ? 1 : 0, up ? 0 : 1);
                Buckets[_window.IndexOf(time)].Add(up ? 1 : 0, up ? 0 : 1);
            }

            internal VoteTotals Totals() =>
                new(Buckets.Sum(b => b.Up), Buckets.Sum(b => b.Down), Partners.Count);
        }
    }

    /// <summary>An upvote / downvote counter of the vote reducers.</summary>
    internal class Tally
    {
        public int Up { get; private set; }
        public int Down { get; private set; }
        public int Total => Up + Down;

        public void Add(int up, int down)
        {
            Up += up;
            Down += down;
        }

        public static Tally Get(Dictionary<string, Tally> tallies, string key)
        {
            if (!tallies.TryGetValue(key, out var tally))
            {
                tallies[key] = tally = new Tally();
            }

            return tally;
        }
    }
}
