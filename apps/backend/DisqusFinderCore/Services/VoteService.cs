using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class VoteService: IVoteService
    {
        private readonly IMongoDao _mongoDao;

        public VoteService(IMongoDao mongoDao, IUserService userService)
        {
            _mongoDao = mongoDao;
        }

        public async Task HandleVote(DisqusVote disqusVote)
        {
            await _mongoDao.AppendVoteAsync(disqusVote);
        }
    }
}