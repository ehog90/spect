using System.Collections.Generic;
using System.Collections.Immutable;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;

namespace DisqusFinderCore.Entities.RestRequests
{
    public class EssentialData
    {
        public ISet<string> RegorTokens => StringExtensions.SimpleRegoringTokens.ToImmutableSortedSet();
        public ISet<string> RegorDoxTokens => StringExtensions.RegorDoxTokens.ToImmutableSortedSet();
        public ISet<string> RegorAllTokens => StringExtensions.RegorAllWatchedTokens.ToImmutableSortedSet();
        public ISet<string> RegorExcludedTokens => StringExtensions.RegorExcludeTokens.ToImmutableSortedSet();
        
        public bool UserNameCacheUpdating { get; set; }

        public List<WatchedForum> WatchedForums { get; set; }
    }
}