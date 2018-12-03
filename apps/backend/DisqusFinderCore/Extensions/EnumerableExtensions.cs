using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Extensions
{
    public class MinMax<T>
    {
        public MinMax(T min, T max)
        {
            Min = min;
            Max = max;
        }

        public T Min { get; }
        public T Max { get; }
    }

    public static class EnumerableExtensions
    {
        public static MinMax<T> MinMax<T>(this IEnumerable<T> enumerable) where T : IComparable
        {
            if (enumerable == null || !enumerable.Any())
            {
                return null;
            }

            var enumerator = enumerable.GetEnumerator();
            enumerator.MoveNext();
            var max = enumerator.Current;
            var min = enumerator.Current;
            while (enumerator.MoveNext())
            {
                if (enumerator.Current.CompareTo(max) > 0)
                {
                    max = enumerator.Current;
                }

                if (enumerator.Current.CompareTo(min) < 0)
                {
                    min = enumerator.Current;
                }
            }

            return new MinMax<T>(min, max);
        }


        public static List<ForumStat> FillWithWatchRulesWithNoResult(this List<ForumStat> forumStats,
            List<WatchedForum> watchedForums, IEnumerable<WatchRule> watchRules, DateTime time)
        {
            foreach (var watchRule in watchRules)
            {
                var forumStat = forumStats.FirstOrDefault(x => x.WatchRuleId == watchRule.Id);
                if (forumStat == null)
                    forumStats.Add(new ForumStat(ForumStatType.WATCH_RULE, watchRule.Id,
                        watchedForums.Select(y => new ForumStatEntry {CommentsCount = 0, Forum = y.DisqusID}).ToList(),
                        time));
                else
                    forumStat.FillWithForumsWithNoResult(watchedForums);
            }

            return forumStats;
        }


        public static List<BasicMediaInfoByForum> ByForum(this IEnumerable<Media> savedMediae)
        {
            return savedMediae.Select(BasicMediaInfo.FromMediaObject).GroupBy(x => x.LastForum)
                
                .Select(x =>
                {
                    return new BasicMediaInfoByForum(x.ToList(), x.Key);
                })
                .OrderByDescending(x => x.SavedMediae.Count).ToList();
        }
    }

    public static class ConcurrentBagExtensions
    {
        public static void AddRange<T>(this ConcurrentBag<T> concurrentBag, IEnumerable<T> items)
        {
            foreach (var item in items)
            {
                concurrentBag.Add(item);
            }
        }
    }
}