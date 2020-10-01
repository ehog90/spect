using System.Threading.Tasks;
using DisqusFinderCore.Entities;

namespace DisqusFinderCore.Interfaces
{
    public interface IDisqusWriteService
    {
        Task HandleVote(DisqusVote disqusVote);
    }
}