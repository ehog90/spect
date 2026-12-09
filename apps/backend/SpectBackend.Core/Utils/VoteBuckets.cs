using System;

namespace SpectBackend.Utils
{
    /// <summary>
    /// The timeline buckets of the vote statistics over [from, to): 1-hour buckets for windows up to 48 hours,
    /// otherwise whole UTC days, contiguous from the bucket that holds <c>from</c>.
    /// </summary>
    public sealed class VoteBuckets
    {
        public VoteBuckets(DateTimeOffset from, DateTimeOffset to)
        {
            if (from >= to) throw new ArgumentException("from must be earlier than to.");
            From = from.ToUniversalTime();
            To = to.ToUniversalTime();
            Hours = To - From <= TimeSpan.FromHours(48) ? 1 : 24;
            First = Hours == 1
                ? new DateTimeOffset(From.Year, From.Month, From.Day, From.Hour, 0, 0, TimeSpan.Zero)
                : new DateTimeOffset(From.Year, From.Month, From.Day, 0, 0, 0, TimeSpan.Zero);
            Count = Math.Max(1, (int) Math.Ceiling((To - First).TotalHours / Hours));
        }

        public DateTimeOffset From { get; }
        public DateTimeOffset To { get; }

        /// <summary>Hours per bucket: 1 or 24.</summary>
        public int Hours { get; }

        /// <summary>Start of the first bucket.</summary>
        public DateTimeOffset First { get; }

        public int Count { get; }

        /// <summary>The bucket of a comment post time (read as UTC), clamped to the window.</summary>
        public int IndexOf(DateTime time)
        {
            var utc = new DateTimeOffset(DateTime.SpecifyKind(time, DateTimeKind.Utc));
            return Math.Clamp((int) Math.Floor((utc - First).TotalHours / Hours), 0, Count - 1);
        }

        public DateTimeOffset StartOf(int index) => First.AddHours((double) index * Hours);
    }
}
