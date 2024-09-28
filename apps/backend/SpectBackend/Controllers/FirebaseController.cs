using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/firebase")]
    public class FirebaseController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public FirebaseController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpPut("registration")]
        public async Task UpdateFirebaseRegistration(CancellationToken cancellationToken,
            [FromBody] FirebaseRegistration registration)
        {
            registration.LastSeen = DateTime.Now;
            await _mongoDao.UpsertFirebaseRegistrationAsync(cancellationToken, registration);
        }

        [HttpPut("registration/{regId}")]
        public async Task<ActionResult<FirebaseCheckResponse>> TouchFirebaseRegistration(
            CancellationToken cancellationToken, [FromRoute] string regId)
        {
            var registration = await _mongoDao.TouchFirebaseRegistrationAsync(cancellationToken, regId);
            if (registration.Exists) return new OkObjectResult(registration);
            return new NotFoundObjectResult(registration);
        }

        [HttpGet("registration/{regId}")]
        public async Task<FirebaseRegistration> GetFirebaseRegistration(CancellationToken cancellationToken,
            [FromRoute] string regId)
        {
            return await _mongoDao.GetFirebaseRegistrationAsync(cancellationToken, regId);
        }

        [HttpDelete("registration/{regId}")]
        public async Task RemoveFirebaseRegistration(CancellationToken cancellationToken, [FromRoute] string regId)
        {
            await _mongoDao.RemoveFirebaseRegistrationAsync(cancellationToken, regId);
        }
    }
}