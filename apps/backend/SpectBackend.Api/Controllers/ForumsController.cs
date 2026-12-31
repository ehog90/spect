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
        private readonly IMongoDao _mongoDao;
        private readonly IWatchedForumsNotifier _notifier;

        public ForumsController(IMongoDao mongoDao, IWatchedForumsNotifier notifier)
        {
            _mongoDao = mongoDao;
            _notifier = notifier;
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
            await _notifier.NotifyChangedAsync(watchedForum.DisqusID);
        }

        /// <summary>Removes a forum from the watched list.</summary>
        [HttpDelete("{disqusId}")]
        public async Task DeleteWatchedForum([FromRoute] string disqusId)
        {
            await _mongoDao.DeleteWatchedForumAsync(disqusId);
            await _notifier.NotifyChangedAsync(disqusId);
        }

        /// <summary>Marks a watched forum as active so the reactor starts ingesting its comments.</summary>
        [HttpPut("{disqusId}/activation")]
        public async Task ActivateWatchedForum([FromRoute] string disqusId)
        {
            await _mongoDao.ActivateWatchedForumAsync(disqusId);
            await _notifier.NotifyChangedAsync(disqusId);
        }

        /// <summary>Marks a watched forum as inactive, pausing ingestion.</summary>
        [HttpDelete("{disqusId}/activation")]
        public async Task DeactivateWatchedForum([FromRoute] string disqusId)
        {
            await _mongoDao.DeactivateWatchedForumAsync(disqusId);
            await _notifier.NotifyChangedAsync(disqusId);
        }

        /// <summary>Switches on a spect-ai-pipeline step for the forum's new comments, for example <c>geolocation</c>.</summary>
        /// <returns>200; 400 for an unknown step.</returns>
        [HttpPut("{disqusId}/ai-pipeline/{step}")]
        public async Task<IActionResult> EnableAiPipelineStep([FromRoute] string disqusId, [FromRoute] string step)
        {
            if (!AiPipelineFlags.Steps.Contains(step))
            {
                return new BadRequestObjectResult(UnknownStepError(step));
            }

            await _mongoDao.SetWatchedForumAiPipelineStepAsync(disqusId, step, true);
            await _notifier.NotifyChangedAsync(disqusId);
            return new OkResult();
        }

        /// <summary>Switches off a spect-ai-pipeline step. What it stored on the comments is kept.</summary>
        /// <returns>200; 400 for an unknown step.</returns>
        [HttpDelete("{disqusId}/ai-pipeline/{step}")]
        public async Task<IActionResult> DisableAiPipelineStep([FromRoute] string disqusId, [FromRoute] string step)
        {
            if (!AiPipelineFlags.Steps.Contains(step))
            {
                return new BadRequestObjectResult(UnknownStepError(step));
            }

            await _mongoDao.SetWatchedForumAiPipelineStepAsync(disqusId, step, false);
            await _notifier.NotifyChangedAsync(disqusId);
            return new OkResult();
        }

        private static string UnknownStepError(string step) =>
            $"Unknown AI pipeline step '{step}'; known: {string.Join(", ", AiPipelineFlags.Steps)}.";
    }
}