using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using System.Threading.Tasks.Dataflow;

namespace SpectBackend.Extensions
{
    public static class ActionBlockExtensions
    {
        public static async Task PostAllAndWait<T>(this ActionBlock<T> actionBlock, IEnumerable<T> items)
        {
            var enumerable = items as T[] ?? items.ToArray();
            foreach (var item in enumerable)
            {
                actionBlock.Post(item);
            }
            actionBlock.Complete();
            if (enumerable.Length > 0)
            {
                await actionBlock.Completion;
            }
        }
    }
}