using System.Threading.Tasks;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IDisqusEnricher
    {
        Task UpdateThreadData(DisqusThread disqusThread);
    }
}