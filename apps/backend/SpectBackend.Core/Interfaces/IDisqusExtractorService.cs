using System.Threading.Tasks;
using SpectBackend.Entities.Disqus;

namespace SpectBackend.Interfaces
{
    public interface IDisqusExtractorService
    {
        Task<DisqusExtractedData> ExtractThreadDataAsync(string threadUrl);
    }
}