using System.Threading.Tasks;

namespace SpectBackend.Interfaces
{
    public interface IServiceTest
    {
        Task<bool> TestInternetConnection();
    }
}