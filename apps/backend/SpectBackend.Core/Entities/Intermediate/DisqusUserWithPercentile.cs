using SpectBackend.Entities.Disqus;

namespace SpectBackend.Entities.Intermediate
{
    public class DisqusUserWithPercentile
    {
        public DisqusUser User { get; set; }

        public double Percentile { get; set; }
    }
}