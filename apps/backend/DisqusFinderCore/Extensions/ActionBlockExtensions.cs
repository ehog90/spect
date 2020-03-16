using System.Collections;
using System.Collections.Generic;
using System.Threading.Tasks.Dataflow;

namespace DisqusFinderCore.Extensions
{
    public static class ActionBlockExtensions
    {
        public static void PostAll<T>(this ActionBlock<T> actionBlock, IEnumerable<T> items)
        {
            foreach (var item in items)
            {
                actionBlock.Post(item);
            }
        }
    }
}