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
    [Route("/api/saved-searches")]
    public class SavedSearchesController : Controller
    {
        private readonly ISavedSearchService _savedSearchService;

        public SavedSearchesController(ISavedSearchService savedSearchService)
        {
            _savedSearchService = savedSearchService;
        }

        [HttpGet("")]
        public async Task<List<SavedSearchResponse>> GetAll(CancellationToken cancellationToken)
        {
            return await _savedSearchService.GetAllAsync(cancellationToken);
        }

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

        [HttpDelete("{id}")]
        public async Task<IActionResult> Delete([FromRoute] string id, CancellationToken cancellationToken)
        {
            await _savedSearchService.DeleteAsync(id, cancellationToken);
            return NoContent();
        }

        [HttpPost("{id}/uses")]
        public async Task<IActionResult> RecordUse([FromRoute] string id, CancellationToken cancellationToken)
        {
            return await _savedSearchService.RecordUseAsync(id, cancellationToken) ? NoContent() : NotFound();
        }
    }
}
