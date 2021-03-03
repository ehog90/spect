using System.Collections.Generic;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Entities.Intermediate
{
    public class WatchRuleAndStat
    {
        public WatchRuleAndStat(WatchRule watchRule, IEnumerable<StatisticsEntry> statistics)
        {
            WatchRule = watchRule;
            Statistics = statistics;
        }

        public WatchRule WatchRule { get; set; }
        public IEnumerable<StatisticsEntry> Statistics { get; set; }
    }
}