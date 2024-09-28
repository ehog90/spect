using System;
using System.Linq;
using System.Runtime.InteropServices;

namespace SpectBackend.Utils
{
    public static class TimeZoneHelper
    {
        private static string IanaToWindows(string ianaZoneId)
        {
            var utcZones = new[] {"Etc/UTC", "Etc/UCT", "Etc/GMT"};
            if (utcZones.Contains(ianaZoneId, StringComparer.Ordinal))
                return "UTC";
            var tzdbSource = NodaTime.TimeZones.TzdbDateTimeZoneSource.Default;
            // resolve any link, since the CLDR doesn't necessarily use canonical IDs
            var links = tzdbSource.CanonicalIdMap
                .Where(x => x.Value.Equals(ianaZoneId, StringComparison.Ordinal))
                .Select(x => x.Key);

            // resolve canonical zones, and include original zone as well
            var possibleZones = tzdbSource.CanonicalIdMap.ContainsKey(ianaZoneId)
                ? links.Concat(new[] {tzdbSource.CanonicalIdMap[ianaZoneId], ianaZoneId})
                : links;

            // map the windows zone
            var mappings = tzdbSource.WindowsMapping.MapZones;
            var item = mappings.FirstOrDefault(x => x.TzdbIds.Any(possibleZones.Contains));
            return item?.WindowsId;
        }

        public static TimeZoneInfo GetTimeZoneBasedOnIanaFallbackToUtc(ref string ianaTimeZoneId)
        {
            bool isWindows = RuntimeInformation
                .IsOSPlatform(OSPlatform.Windows);

            if (isWindows)
            {
                var tzWindowsName = IanaToWindows(ianaTimeZoneId);
                if (tzWindowsName == null)
                {
                    ianaTimeZoneId = "Etc/UTC";
                    tzWindowsName = IanaToWindows(ianaTimeZoneId);
                }

                return TimeZoneInfo.FindSystemTimeZoneById(tzWindowsName);
            }

            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(ianaTimeZoneId);
            }
            catch (Exception)
            {
                // ignored
            }

            ianaTimeZoneId = "Etc/UTC";
            return TimeZoneInfo.FindSystemTimeZoneById(ianaTimeZoneId);
        }
    }
}