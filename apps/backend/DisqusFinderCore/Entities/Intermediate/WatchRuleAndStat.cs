using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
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