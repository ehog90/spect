using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>CRUD operations for saved comment searches that can be replayed on demand.</summary>
    [Route("/api/saved-searches")]
    public class SavedSearchesController : Controller
    {
        private readonly ISavedSearchService _savedSearchService;

        public SavedSearchesController(ISavedSearchService savedSearchService)
        {
            _savedSearchService = savedSearchService;
        }

        /// <summary>Returns all saved searches.</summary>
        [HttpGet("")]
        public async Task<List<SavedSearchResponse>> GetAll(CancellationToken cancellationToken)
        {
            return await _savedSearchService.GetAllAsync(cancellationToken);
        }

        /// <summary>Creates a new saved search, or returns the existing one if an identical search is already saved.</summary>
        /// <returns>201 Created with the new search, 200 OK with the existing search, or 422 if the maximum count is reached.</returns>
        [HttpPost("")]
        public async Task<IActionResult> Create([FromBody] SavedSearchCreateRequest request,
            CancellationToken cancellationToken)
        {
            var result = await _savedSearchService.CreateAsync(request, cancellationToken);
            return result.Status switch
            {
                SavedSearchCreateStatus.Created => StatusCode(StatusCodes.Status201Created, result.SavedSearch),
                SavedSearchCreateStatus.Existing => Ok(result.SavedSearch),
                SavedSearchCreateStatus.Invalid => ValidationProblem(
                    new ValidationProblemDetails(result.Errors.ToDictionary(x => x.Key, x => x.Value))),
                _ => Problem(
                    detail: "The maximum number of saved searches is reached.",
                    statusCode: StatusCodes.Status422UnprocessableEntity)
            };
        }

        /// <summary>Deletes a saved search by its ID.</summary>
        /// <param name="id">Saved search ID.</param>
        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete([FromRoute] string id, CancellationToken cancellationToken)
        {
            await _savedSearchService.DeleteAsync(id, cancellationToken);
            return NoContent();
        }

        /// <summary>Records a use event for a saved search, incrementing its use counter and updating the last-used timestamp.</summary>
        /// <param name="id">Saved search ID.</param>
        /// <returns>204 No Content on success; 404 if not found.</returns>
        [HttpPost("{id}/uses")]
        public async Task<IActionResult> RecordUse([FromRoute] string id, CancellationToken cancellationToken)
        {
            return await _savedSearchService.RecordUseAsync(id, cancellationToken) ? NoContent() : NotFound();
        }
    }
}
