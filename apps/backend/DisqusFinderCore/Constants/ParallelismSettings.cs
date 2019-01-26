using System.Threading.Tasks;

namespace DisqusFinderCore.Constants
{
    public class ParallelismSettings
    {
        public static ParallelOptions GlobalParallelOptions = new ParallelOptions
        {
            MaxDegreeOfParallelism = 2
        };
    }
}