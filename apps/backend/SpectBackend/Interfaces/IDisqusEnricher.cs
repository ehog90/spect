using System.Threading.Tasks;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IDisqusEnricher
    {
        Task<Comment> EnrichWithThread(DisqusComment disqusComment);

        Task<Comment> EnrichWithThread(Comment comment, string threadId);
    }
}