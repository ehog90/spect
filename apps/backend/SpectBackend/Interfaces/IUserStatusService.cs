using System;
using System.Threading.Tasks;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Interfaces
{
    public interface IUserStatusService
    {
        Task<Tuple<EntityStatus, DisqusUser>> GetStatusForUser(string userId);
    }
}