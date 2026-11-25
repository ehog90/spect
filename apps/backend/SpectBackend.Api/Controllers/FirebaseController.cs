using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Manages Firebase Cloud Messaging device registrations for push notifications.</summary>
    [Route("/api/firebase")]
    public class FirebaseController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public FirebaseController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        /// <summary>Creates or updates a Firebase device registration.</summary>
        /// <param name="registration">The registration payload containing the FCM token and device metadata.</param>
        [HttpPut("registration")]
        public async Task UpdateFirebaseRegistration(CancellationToken cancellationToken,
            [FromBody] FirebaseRegistration registration)
        {
            registration.LastSeen = DateTime.Now;
            await _mongoDao.UpsertFirebaseRegistrationAsync(cancellationToken, registration);
        }

        /// <summary>Refreshes the last-seen timestamp for a registration, returning whether it exists.</summary>
        /// <param name="regId">The FCM registration token / device ID.</param>
        /// <returns>200 with the registration if found; 404 otherwise.</returns>
        [HttpPut("registration/{regId}")]
        public async Task<ActionResult<FirebaseCheckResponse>> TouchFirebaseRegistration(
            CancellationToken cancellationToken, [FromRoute] string regId)
        {
            var registration = await _mongoDao.TouchFirebaseRegistrationAsync(cancellationToken, regId);
            if (registration.Exists) return new OkObjectResult(registration);
            return new NotFoundObjectResult(registration);
        }

        /// <summary>Returns the Firebase registration for a given device ID.</summary>
        /// <param name="regId">The FCM registration token / device ID.</param>
        [HttpGet("registration/{regId}")]
        public async Task<FirebaseRegistration> GetFirebaseRegistration(CancellationToken cancellationToken,
            [FromRoute] string regId)
        {
            return await _mongoDao.GetFirebaseRegistrationAsync(cancellationToken, regId);
        }

        /// <summary>Removes a Firebase registration so the device no longer receives push notifications.</summary>
        /// <param name="regId">The FCM registration token / device ID to remove.</param>
        [HttpDelete("registration/{regId}")]
        public async Task RemoveFirebaseRegistration(CancellationToken cancellationToken, [FromRoute] string regId)
        {
            await _mongoDao.RemoveFirebaseRegistrationAsync(cancellationToken, regId);
        }
    }
}