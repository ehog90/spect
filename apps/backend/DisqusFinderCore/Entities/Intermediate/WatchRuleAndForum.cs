using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class WatchRuleAndEntity
    {
        public WatchedForum WatchedForum;
        public WatchRule WatchRule;

        public WatchRuleAndEntity(WatchRule watchRule, WatchedForum watchedForum)
        {
            WatchRule = watchRule;
            WatchedForum = watchedForum;
        }
    }
}