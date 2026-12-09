using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using SpectBackend.Entities.RestRequests;

namespace SpectBackend.Interfaces
{
    public enum SavedSearchCreateStatus
    {
        Created,
        Existing,
        Invalid,
        LimitReached
    }

    public record SavedSearchCreateResult(
        SavedSearchCreateStatus Status,
        SavedSearchResponse SavedSearch = null,
        IReadOnlyDictionary<string, string[]> Errors = null);

    public interface ISavedSearchService
    {
        Task<List<SavedSearchResponse>> GetAllAsync(CancellationToken cancellationToken = default);

        Task<SavedSearchCreateResult> CreateAsync(SavedSearchCreateRequest request,
            CancellationToken cancellationToken = default);

        Task DeleteAsync(string id, CancellationToken cancellationToken = default);

        Task<bool> RecordUseAsync(string id, CancellationToken cancellationToken = default);
    }
}
