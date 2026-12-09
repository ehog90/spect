using System.Collections.Generic;
using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Extensions
{
    public static class CommentChronologyExtensions
    {
        public static Dictionary<string, int> GetParticipatedUsers(this IEnumerable<CommentChronology> chronologies)
        {
            var result = new Dictionary<string, int>();
            foreach (var c in chronologies)
                c.AccumulateUsers(result);
            return result;
        }
    }
}