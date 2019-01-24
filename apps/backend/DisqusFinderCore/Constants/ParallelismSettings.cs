using System.Threading.Tasks;

namespace DisqusFinderCore.Constants
{
    public class ParallelSettings
    {
        public ParallelOptions GlobalParallelOptions = new ParallelOptions
        {
            MaxDegreeOfParallelism = 2
        };
    }
}