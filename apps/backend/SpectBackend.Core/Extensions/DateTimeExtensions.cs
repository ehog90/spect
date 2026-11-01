using System;

namespace SpectBackend.Extensions
{
    public static class DateTimeExtensions
    {
        private static readonly DateTime UnixEpoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);

        public static DateTime RemoveSecondsAndMilliseconds(this DateTime dateTime)
        {
            return new DateTime(
                dateTime.Year, dateTime.Month, dateTime.Day, dateTime.Hour, dateTime.Minute, 0, 0, dateTime.Kind);
        }

        public static DateTime FloorToMinutes(this DateTime dateTime, int minutes)
        {
            var ticksPerBucket = TimeSpan.TicksPerMinute * minutes;
            return new DateTime(dateTime.Ticks - dateTime.Ticks % ticksPerBucket, dateTime.Kind);
        }

        public static long ToUnixMilliseconds(this DateTime dateTime)
        {
            var univDateTime = dateTime.ToUniversalTime();
            return (long) (univDateTime - UnixEpoch).TotalMilliseconds;
        }
    }
}