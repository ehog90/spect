using System;

namespace DisqusFinderCore.Extensions
{
    public static class DateTimeExtensions
    {
        public static DateTime RemoveSecondsAndMilliseconds(this DateTime dateTime)
        {
            return new DateTime(
                dateTime.Year, dateTime.Month, dateTime.Day, dateTime.Hour, dateTime.Minute, 0, 0, dateTime.Kind);
        }
    }
}