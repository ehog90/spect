using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>CRUD operations for the set of watched Disqus forums.</summary>
    [Route("/api/watched-forums")]
    public class ForumsController : Controller
    {
        private IMongoDao _mongoDao;

        public ForumsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        /// <summary>Returns all watched forums.</summary>
        [HttpGet("")]
        public async Task<IEnumerable<WatchedForum>> GetAllWatchedForums(CancellationToken cancellationToken)
        {
            return await _mongoDao.GetAllWatchedForumsAsync(cancellationToken);
        }

        /// <summary>Returns a single watched forum by its Disqus ID.</summary>
        /// <param name="disqusId">The Disqus forum short name / ID.</param>
        /// <returns>200 with the forum; 404 if not found.</returns>
        [HttpGet("{disqusId}")]
        public async Task<ActionResult<WatchedForum>> GetWatchedForum([FromRoute] string disqusId,
            CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetWatchedForumAsync(disqusId, cancellationToken);
            if (result == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(result);
        }

        /// <summary>Creates or replaces a watched forum entry.</summary>
        [HttpPut("")]
        public async Task UpsertWatchedForum([FromBody] WatchedForum watchedForum)
        {
            await _mongoDao.UpsertWatchedForumAsync(watchedForum);
        }

        /// <summary>Removes a forum from the watched list.</summary>
        [HttpDelete("{disqusId}")]
        public async Task DeleteWatchedForum([FromRoute] string disqusId)
        {
            await _mongoDao.DeleteWatchedForumAsync(disqusId);
        }

        /// <summary>Marks a watched forum as active so the reactor starts ingesting its comments.</summary>
        [HttpPut("{disqusId}/activation")]
        public async Task ActivateWatchedForum([FromRoute] string disqusId)
        {
            await _mongoDao.ActivateWatchedForumAsync(disqusId);
        }

        /// <summary>Marks a watched forum as inactive, pausing ingestion.</summary>
        [HttpDelete("{disqusId}/activation")]
        public async Task DeactivateWatchedForum([FromRoute] string disqusId)
        {
            await _mongoDao.DeactivateWatchedForumAsync(disqusId);
        }

        /// <summary>Turns on geolocation: the localizer looks for places in the forum's new comments.</summary>
        [HttpPut("{disqusId}/geolocation")]
        public async Task EnableGeolocation([FromRoute] string disqusId)
        {
            await _mongoDao.SetWatchedForumGeolocatableAsync(disqusId, true);
        }

        /// <summary>Turns off geolocation. The places already found are kept.</summary>
        [HttpDelete("{disqusId}/geolocation")]
        public async Task DisableGeolocation([FromRoute] string disqusId)
        {
            await _mongoDao.SetWatchedForumGeolocatableAsync(disqusId, false);
        }
    }
}