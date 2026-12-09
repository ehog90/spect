using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Enums;

namespace SpectBackend.Interfaces
{
    /// <summary>
    /// Read-through Redis cache in front of the "latest media" feed (the <c>all/last</c> endpoint and its
    /// stream variant). Signatures mirror the corresponding <see cref="IMongoDao"/> media reads.
    /// </summary>
    public interface IMediaCache
    {
        Task<List<MediaWithComments>> GetSavedMediaAsync(CancellationToken cancellationToken, TimeSpan? timeSpan,
            ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, MediaCursor before = null);

        IAsyncEnumerable<MediaWithComments> GetSavedMediaStreamAsync(CancellationToken cancellationToken,
            TimeSpan? timeSpan, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, MediaCursor before = null);

        /// <summary>
        /// Inserts or updates a single item in the cached latest-media window (re-saves reposition it), then
        /// trims the window to its size cap. Called by the Processor on save. Never throws on Redis failure.
        /// </summary>
        Task AddToLatestAsync(MediaWithComments media);

        /// <summary>
        /// Removes an item from the cached latest-media window so a deleted item is not served from cache.
        /// </summary>
        Task RemoveFromLatestAsync(string name);

        /// <summary>
        /// Rebuilds the latest-media window from Mongo so the first requests after a cold start / Redis flush
        /// are served from cache. Best-effort.
        /// </summary>
        Task WarmLatestAsync(CancellationToken cancellationToken = default);
    }
}
