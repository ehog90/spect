using System.Threading.Tasks;
using SpectBackend.Entities.Disqus;

namespace SpectBackend.Interfaces
{
    public interface IDisqusWriteService
    {
        Task HandleVote(DisqusVote disqusVote);
    }
}