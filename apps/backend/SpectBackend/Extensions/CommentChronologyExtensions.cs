using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Extensions
{
    public static class CommentChronologyExtensions
    {
        public static Dictionary<string, int> GetParticipatedUsers(this IEnumerable<CommentChronology> chronologies)
        {
            return chronologies.Select(c => c.GetParticipatedUsers()).SelectMany(x => x).Aggregate(
                new Dictionary<string, int>(),
                (acc, curr) =>
                {
                    if (acc.ContainsKey(curr.Key))
                    {
                        acc[curr.Key] += curr.Value;
                        return acc;
                    }

                    acc[curr.Key] = curr.Value;
                    return acc;
                });
        }
    }
}