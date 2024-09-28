using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;

namespace SpectBackend.Entities.RestRequests
{
    public class HighchartsForumData
    {
        public string Color { get; set; }

        public List<List<long>> Data { get; set; }
        public string Name { get; set; }
        public string Key { get; set; }

        public HighchartsForumData(WatchedForum watchedForum, List<StatisticsEntry> data)
        {
            Color = watchedForum.VisualData.BackgroundColor;
            Name = watchedForum.Name;
            Key = watchedForum.DisqusID;

            Data = data.Select(entry =>
            {
                var unixTime = entry.Time.ToUnixMilliseconds();
                var value = entry.Entries.ContainsKey(watchedForum.DisqusID) ? entry.Entries[watchedForum.DisqusID] : 0;
                return new List<long> {unixTime, value};
            }).ToList();
        }
    }
}