using System;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/firebase-registration")]
    public class FirebaseController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public FirebaseController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }
        
        [HttpPut("")]
        public void UpdateFirebaseRegistration([FromBody] FirebaseRegistration registration)
        {
            registration.LastSeen = DateTime.Now;
            _mongoDao.UpsertFirebaseRegistration(registration);
        }

        [HttpPut("{regId}")]
        public ActionResult<FirebaseCheckResponse> TouchFirebaseRegistration([FromRoute] string regId)
        {
            var registration = _mongoDao.TouchFirebaseRegistration(regId);
            if (registration.Exists) return new OkObjectResult(registration);

            return new NotFoundObjectResult(registration);
        }

        [HttpGet("{regId}")]
        public FirebaseRegistration GetFirebaseRegistration([FromRoute] string regId)
        {
            return _mongoDao.GetFirebaseRegistration(regId);
        }
        
        [HttpDelete("{regId}")]
        public void RemoveFirebaseRegistration([FromRoute] string regId)
        {
            _mongoDao.RemoveFirebaseRegistration(regId);
        }
    }
}