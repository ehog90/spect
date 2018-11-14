using System;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IUserStatusService
    {
        Task<Tuple<EntityStatus, DisqusUser>> GetStatusForUser(string userId);
    }
}