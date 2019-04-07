using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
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

        public static List<BasicMediaInfoByForum> ByForum(this IEnumerable<MediaWithComments> savedMediae)
        {
            return savedMediae.Select(BasicMediaInfo.FromMediaObject).GroupBy(x => x.LastForum)
                .Select(x => { return new BasicMediaInfoByForum(x.ToList(), x.Key); })
                .OrderByDescending(x => x.SavedMediae.Count).ToList();
        }
        
        
    }
}