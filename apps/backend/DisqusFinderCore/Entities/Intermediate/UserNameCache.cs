using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class UserNameCache : IUserNameCache
    {
        public bool Updating { get; private set; }


        private readonly ConcurrentDictionary<string, HashSet<string>> _cache =
            new ConcurrentDictionary<string, HashSet<string>>();


        public void Include(BasicUserData basicUserData)
        {
            foreach (var keyword in basicUserData.Keywords)
            {
                if (keyword == null)
                {
                    continue;
                }

                var normalizedKeyword = keyword.ToLowerInvariant();

                if (_cache.ContainsKey(normalizedKeyword))
                {
                    _cache[normalizedKeyword].Add(basicUserData.UserId);
                }
                else
                {
                    _cache[normalizedKeyword] = new HashSet<string> {basicUserData.UserId};
                }
            }
        }

        public void Include(IEnumerable<BasicUserData> basicUserDatas)
        {
            foreach (var basicUserData in basicUserDatas)
            {
                Include(basicUserData);
            }
        }

        public HashSet<string> SearchUsers(string prefix)
        {
            if (string.IsNullOrEmpty(prefix) || string.IsNullOrWhiteSpace(prefix))
            {
                return new HashSet<string>();
            }


            var searchResults = _cache.Keys.Where(k => k.StartsWith(prefix))
                .Select(x => _cache[x]).ToList();

            var finalResults = new HashSet<string>();
            foreach (var searchResult in searchResults)
            {
                foreach (var userId in searchResult)
                {
                    finalResults.Add(userId);
                }
            }
            return finalResults;
        }

        public void Empty()
        {
            _cache.Clear();
            Updating = true;
        }

        public void Release()
        {
            Updating = false;
        }
    }
}