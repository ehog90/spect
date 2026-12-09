using System;
using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Mongo;
using SpectBackend.Enums;

namespace SpectBackend.Entities.RestRequests
{
    public class HighchartsOutdatedUsersChart
    {
        public List<HighchartsOutdatedUsersSeries> Series { get; }

        public HighchartsOutdatedUsersChart(IEnumerable<UserBackfillRun> snapshots)
        {
            var ordered = snapshots.OrderBy(s => s.CreatedAt).ToList();
            Series = new List<HighchartsOutdatedUsersSeries>
            {
                BuildSeries(UserBackfillSeries.TotalUsers,
                    ordered.Select(s => new HighchartsOutdatedUsersPoint(s, s.TotalUsers))),
                BuildSeries(UserBackfillSeries.ProcessedUsers,
                    ordered.Select(s => new HighchartsOutdatedUsersPoint(s, s.ProcessedUsers))),
                BuildSeries(UserBackfillSeries.ProgressPercent, ordered.Select(s => new HighchartsOutdatedUsersPoint(s,
                    s.TotalUsers == null ? null
                        : s.TotalUsers == 0 ? 0
                        : Math.Round(s.ProcessedUsers * 100.0 / s.TotalUsers.Value, 1)))),
                BuildSeries(UserBackfillSeries.RunTimeSec,
                    ordered.Select(s => new HighchartsOutdatedUsersPoint(s, s.RunTimeSec))),
            };
        }

        private static HighchartsOutdatedUsersSeries BuildSeries(UserBackfillSeries series,
            IEnumerable<HighchartsOutdatedUsersPoint> data)
        {
            return new HighchartsOutdatedUsersSeries(series, GetName(series), data);
        }

        private static string GetName(UserBackfillSeries series) => series switch
        {
            UserBackfillSeries.TotalUsers => "Total users",
            UserBackfillSeries.ProcessedUsers => "Processed users",
            UserBackfillSeries.ProgressPercent => "Progress (%)",
            UserBackfillSeries.RunTimeSec => "Run time (sec)",
            _ => throw new ArgumentOutOfRangeException(nameof(series), series, null),
        };
    }

    public class HighchartsOutdatedUsersSeries
    {
        public UserBackfillSeries Series { get; }
        public string Name { get; }
        public List<HighchartsOutdatedUsersPoint> Data { get; }

        public HighchartsOutdatedUsersSeries(UserBackfillSeries series, string name,
            IEnumerable<HighchartsOutdatedUsersPoint> data)
        {
            Series = series;
            Name = name;
            Data = data.ToList();
        }
    }

    public class HighchartsOutdatedUsersPoint
    {
        // Epoch milliseconds of the snapshot's createdAt, for a Highcharts datetime axis.
        public long X { get; }
        // Null when the value is not known yet (totalUsers is null while counting).
        public double? Y { get; }
        public string SnapshotId { get; }
        public string Status { get; }

        public HighchartsOutdatedUsersPoint(UserBackfillRun snapshot, double? y)
        {
            X = new DateTimeOffset(DateTime.SpecifyKind(snapshot.CreatedAt, DateTimeKind.Utc)).ToUnixTimeMilliseconds();
            Y = y;
            SnapshotId = snapshot.SnapshotId;
            Status = snapshot.Status;
        }
    }
}
