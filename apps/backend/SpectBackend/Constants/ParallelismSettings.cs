using System.Threading.Tasks;

namespace SpectBackend.Constants
{
    public class ParallelismSettings
    {
        public static readonly ParallelOptions GlobalParallelOptions = new ParallelOptions
        {
            MaxDegreeOfParallelism = 2
        };
    }
}