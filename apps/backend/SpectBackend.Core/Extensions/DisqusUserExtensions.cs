using System.Collections.Generic;
using System.Linq;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Intermediate;

namespace SpectBackend.Extensions
{
    public static class DisqusUserExtensions
    {
        public static List<DisqusUserWithPercentile> CalculatePercentile(this List<DisqusUser> users)
        {
            float count = users.Count;


            return users.Select((user, index) => new DisqusUserWithPercentile
                {User = user, Percentile = (1.0 - (float) index * (1.0 / count)) * 100.0}).ToList();
        }
    }
}