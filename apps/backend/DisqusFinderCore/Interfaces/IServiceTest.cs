using System.Threading.Tasks;

namespace DisqusFinderCore.Interfaces
{
    public interface IServiceTest
    {
        Task<bool> TestInternetConnection();
    }
}