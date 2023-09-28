using System.Threading.Tasks;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IDisqusEnricher
    {
        Task EnrichWithThreadAsync(Comment comment);
    }
}