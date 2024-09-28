using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/robots")]
    public class RobotsController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public RobotsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("")]
        public async Task<List<DisqusCredential>> GetAllRobots(CancellationToken cancellationToken)
        {
            return await _mongoDao.GetAllRobotsAsync(cancellationToken);
        }


        [HttpPost("")]
        public async Task AddNewRobot(CancellationToken cancellationToken,
            [FromQuery] string apiKey, [FromQuery] string accessToken, [FromQuery] string secret,
            [FromQuery] string notes)
        {
            var credential = new DisqusCredential(apiKey, accessToken, secret, notes);
            await _mongoDao.AddRobotAsync(cancellationToken, credential);
        }

        [HttpDelete("")]
        public async Task AddNewRobot(CancellationToken cancellationToken,
            [FromQuery] string apiKey)
        {
            await _mongoDao.RemoveRobotAsync(cancellationToken, apiKey);
        }
    }
}