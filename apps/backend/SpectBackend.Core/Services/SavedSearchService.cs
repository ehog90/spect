using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using MongoDB.Bson;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Services
{
    public class SavedSearchService : ISavedSearchService
    {
        public const int MaxSavedSearches = 200;

        private readonly IMongoDao _mongoDao;
        private readonly TimeProvider _timeProvider;

        public SavedSearchService(IMongoDao mongoDao, TimeProvider timeProvider)
        {
            _mongoDao = mongoDao;
            _timeProvider = timeProvider;
        }

        public async Task<List<SavedSearchResponse>> GetAllAsync(CancellationToken cancellationToken = default)
        {
            var savedSearches = await _mongoDao.GetSavedSearchesAsync(MaxSavedSearches, cancellationToken);
            return savedSearches.Select(ToResponse).ToList();
        }

        public async Task<SavedSearchCreateResult> CreateAsync(SavedSearchCreateRequest request,
            CancellationToken cancellationToken = default)
        {
            if (!SavedSearchValidator.TryNormalize(request, out var name, out var query, out var errors))
            {
                return new SavedSearchCreateResult(SavedSearchCreateStatus.Invalid, Errors: errors);
            }

            var queryHash = SavedSearchValidator.ComputeQueryHash(query);

            // Checked before the limit so that re-saving an existing search still works at the limit.
            var existing = await _mongoDao.GetSavedSearchByQueryHashAsync(queryHash, cancellationToken);
            if (existing != null)
            {
                return new SavedSearchCreateResult(SavedSearchCreateStatus.Existing, ToResponse(existing));
            }

            // Not atomic with the insert; a few extra documents under a race are acceptable.
            if (await _mongoDao.CountSavedSearchesAsync(cancellationToken) >= MaxSavedSearches)
            {
                return new SavedSearchCreateResult(SavedSearchCreateStatus.LimitReached);
            }

            var now = _timeProvider.GetUtcNow().UtcDateTime;
            var savedSearch = new SavedSearch
            {
                Id = ObjectId.GenerateNewId(),
                Name = name,
                Texts = query.Texts,
                UserIds = query.UserIds,
                ForumIds = query.ForumIds,
                Op = query.Op,
                QueryHash = queryHash,
                // MongoDB stores milliseconds; truncate so the response equals what a later list returns.
                CreatedAt = new DateTime(now.Ticks - now.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc),
                LastUsedAt = null,
                UseCount = 0
            };

            if (await _mongoDao.TryInsertSavedSearchAsync(savedSearch, cancellationToken))
            {
                return new SavedSearchCreateResult(SavedSearchCreateStatus.Created, ToResponse(savedSearch));
            }

            // Lost a race against an identical save.
            existing = await _mongoDao.GetSavedSearchByQueryHashAsync(queryHash, cancellationToken);
            return existing != null
                ? new SavedSearchCreateResult(SavedSearchCreateStatus.Existing, ToResponse(existing))
                : throw new InvalidOperationException("Saved search insert reported a duplicate that cannot be found.");
        }

        public async Task DeleteAsync(string id, CancellationToken cancellationToken = default)
        {
            if (ObjectId.TryParse(id, out var objectId))
            {
                await _mongoDao.DeleteSavedSearchAsync(objectId, cancellationToken);
            }
        }

        public async Task<bool> RecordUseAsync(string id, CancellationToken cancellationToken = default)
        {
            if (!ObjectId.TryParse(id, out var objectId))
            {
                return false;
            }

            var now = _timeProvider.GetUtcNow().UtcDateTime;
            return await _mongoDao.RecordSavedSearchUseAsync(objectId, now, cancellationToken);
        }

        private static SavedSearchResponse ToResponse(SavedSearch savedSearch)
        {
            return new SavedSearchResponse
            {
                Id = savedSearch.Id.ToString(),
                Name = savedSearch.Name,
                Query = new SavedSearchQuery
                {
                    Texts = savedSearch.Texts,
                    UserIds = savedSearch.UserIds,
                    ForumIds = savedSearch.ForumIds,
                    Op = savedSearch.Op
                },
                CreatedAt = savedSearch.CreatedAt,
                LastUsedAt = savedSearch.LastUsedAt,
                UseCount = savedSearch.UseCount
            };
        }
    }
}
