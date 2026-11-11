using System;
using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.RestRequests
{
    public class HighchartsOutdatedUsersChart
    {
        public List<HighchartsOutdatedUsersSeries> Series { get; }

        public HighchartsOutdatedUsersChart(IEnumerable<OutdatedUsersSnapshot> snapshots)
        {
            var ordered = snapshots.OrderBy(s => s.CreatedAt).ToList();
            Series = new List<HighchartsOutdatedUsersSeries>
            {
                new("Total users", ordered.Select(s => new HighchartsOutdatedUsersPoint(s, s.TotalUsers))),
                new("Processed users", ordered.Select(s => new HighchartsOutdatedUsersPoint(s, s.ProcessedUsers))),
                new("Progress (%)", ordered.Select(s => new HighchartsOutdatedUsersPoint(s,
                    s.TotalUsers == 0 ? 0 : Math.Round(s.ProcessedUsers * 100.0 / s.TotalUsers, 1)))),
            };
        }
    }

    public class HighchartsOutdatedUsersSeries
    {
        public string Name { get; }
        public List<HighchartsOutdatedUsersPoint> Data { get; }

        public HighchartsOutdatedUsersSeries(string name, IEnumerable<HighchartsOutdatedUsersPoint> data)
        {
            Name = name;
            Data = data.ToList();
        }
    }

    public class HighchartsOutdatedUsersPoint
    {
        // Epoch milliseconds of the snapshot's createdAt, for a Highcharts datetime axis.
        public long X { get; }
        public double Y { get; }
        public string SnapshotId { get; }
        public string Status { get; }

        public HighchartsOutdatedUsersPoint(OutdatedUsersSnapshot snapshot, double y)
        {
            X = new DateTimeOffset(DateTime.SpecifyKind(snapshot.CreatedAt, DateTimeKind.Utc)).ToUnixTimeMilliseconds();
            Y = y;
            SnapshotId = snapshot.SnapshotId;
            Status = snapshot.Status;
        }
    }
}
