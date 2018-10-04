using System.Collections.Generic;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities
{
    public class WatchRuleAndStat
    {
        public WatchRuleAndStat(WatchRule watchRule, IEnumerable<ForumStat> statistics)
        {
            WatchRule = watchRule;
            Statistics = statistics;
        }

        public WatchRule WatchRule { get; set; }
        public IEnumerable<ForumStat> Statistics { get; set; }
    }
}