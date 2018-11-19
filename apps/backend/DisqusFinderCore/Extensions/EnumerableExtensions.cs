using System;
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

        public static IEnumerable<SavedMediaByForum> ByForum(this IEnumerable<Media> savedMediae)
        {
            return savedMediae.GroupBy(x => x.LastForum)
                .Select(x =>
                {
                    return new SavedMediaByForum
                    {
                        Forum = x.Key,
                        SavedMediae = x.OrderByDescending(y => y.LastTime)
                    };
                }).OrderByDescending(x => x.SavedMediae.Count());
        }
    }
}