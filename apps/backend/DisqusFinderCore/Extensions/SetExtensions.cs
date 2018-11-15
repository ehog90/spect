using System;
using System.Collections.Generic;

namespace DisqusFinderCore.Extensions
{
    public static class SetExtensions
    {
        public static HashSet<T> CreateUnion<T>(this HashSet<T> primarySource, params HashSet<T>[] others)
        {
            var newSet = new HashSet<T>(primarySource);
            foreach (var hashSet in others)
            {
                foreach (var value in hashSet)
                {
                    newSet.Add(value);
                }
            }

            return newSet;
        }
    }
}