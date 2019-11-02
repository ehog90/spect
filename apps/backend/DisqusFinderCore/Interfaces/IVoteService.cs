using System.Threading.Tasks;
using DisqusFinderCore.Entities;

namespace DisqusFinderCore.Interfaces
{
    public interface IVoteService
    {
        Task HandleVote(DisqusVote disqusVote);
    }
}