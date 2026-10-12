using System;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using Newtonsoft.Json;
using StackExchange.Redis;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Enums;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    /// <summary>
    /// Write-through Redis cache for the canonical "latest media" feed (<c>all/last</c> with
    /// forumId=ALL, imageKind=ALL). Keeps a bounded, sorted window of the most recent items that is updated
    /// incrementally as media is saved — no evict-and-rebuild.
    /// <list type="bullet">
    /// <item>A sorted set <c>media:v1:last:feed</c> (member = media name, score = LastTime) holds the newest
    /// <c>MEDIA_CACHE_MAX_ITEMS</c> items; a hash <c>media:v1:last:items</c> holds their JSON payloads.</item>
    /// <item>The Processor calls <see cref="AddToLatestAsync"/> on save (insert/update + trim) and
    /// <see cref="RemoveFromLatestAsync"/> on delete.</item>
    /// <item>Reads serve a page from the window only when it is fully covered; once pagination walks past the
    /// cached window (or the cache is cold, or a filter is applied) the read falls back to Mongo.</item>
    /// </list>
    /// Entries carry a TTL (<c>MEDIA_CACHE_TTL_DAYS</c>, default 3) refreshed on every write. If Redis is
    /// unavailable every operation falls through to <see cref="IMongoDao"/>.
    /// </summary>
    public class MediaCache : IMediaCache
    {
        private const string KeyPrefix = "media:v1:";
        private const string FeedKey = KeyPrefix + "last:feed";
        private const string ItemsKey = KeyPrefix + "last:items";

        private static readonly JsonSerializerSettings SerializerSettings = new()
        {
            DateTimeZoneHandling = DateTimeZoneHandling.Utc
        };

        private readonly IMongoDao _mongoDao;
        private readonly ILogger<MediaCache> _logger;
        private readonly IDatabase _database;
        private readonly TimeSpan _ttl;
        private readonly int _maxItems;

        public MediaCache(IMongoDao mongoDao, IConnectionMultiplexer multiplexer, ILogger<MediaCache> logger)
        {
            _mongoDao = mongoDao;
            _logger = logger;
            _ttl = ResolveTtl();
            _maxItems = ResolveMaxItems();
            _database = multiplexer.GetDatabase();
        }

        private static TimeSpan ResolveTtl()
        {
            var ttlDays = 3d;
            var configured = Environment.GetEnvironmentVariable("MEDIA_CACHE_TTL_DAYS");
            if (double.TryParse(configured, NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed) &&
                parsed > 0)
                ttlDays = parsed;
            return TimeSpan.FromDays(ttlDays);
        }

        private static int ResolveMaxItems()
        {
            var maxItems = 500;
            var configured = Environment.GetEnvironmentVariable("MEDIA_CACHE_MAX_ITEMS");
            if (int.TryParse(configured, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) &&
                parsed > 0)
                maxItems = parsed;
            return maxItems;
        }

        public async Task<List<MediaWithComments>> GetSavedMediaAsync(CancellationToken cancellationToken,
            TimeSpan? timeSpan, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL", int limit = 0,
            MediaCursor before = null)
        {
            if (IsCanonicalFeed(timeSpan, imageKind, forumId) && limit > 0 && limit <= _maxItems)
            {
                var cached = await TryServeFromCacheAsync(limit, before);
                if (cached != null)
                    return cached;
            }

            // Cold cache, a page beyond the cached window, or a filtered query: go to the source of truth.
            return await _mongoDao.GetSavedMediaAsync(cancellationToken, timeSpan, imageKind, forumId, limit, before);
        }

        public async IAsyncEnumerable<MediaWithComments> GetSavedMediaStreamAsync(
            [EnumeratorCancellation] CancellationToken cancellationToken, TimeSpan? timeSpan,
            ImageKind imageKind = ImageKind.ALL, string forumId = "ALL", int limit = 0, MediaCursor before = null)
        {
            // Shares the window with the non-stream path; materialized before streaming (bounded by limit).
            var items = await GetSavedMediaAsync(cancellationToken, timeSpan, imageKind, forumId, limit, before);
            foreach (var item in items)
            {
                cancellationToken.ThrowIfCancellationRequested();
                yield return item;
            }
        }

        /// <summary>
        /// Inserts or updates a single item in the latest-feed window (re-saves move it to its new position),
        /// then trims the window back to its size cap. Best-effort — Redis failures are logged and swallowed
        /// so they never fail the save that triggered them.
        /// </summary>
        public async Task AddToLatestAsync(MediaWithComments media)
        {
            if (string.IsNullOrEmpty(media?.Name))
                return;
            try
            {
                var json = JsonConvert.SerializeObject(media, SerializerSettings);
                // Payload first, then index: a reader that sees the name in the feed always finds its payload.
                await _database.HashSetAsync(ItemsKey, media.Name, json);
                await _database.SortedSetAddAsync(FeedKey, media.Name, ToScore(media.LastTime));
                await TrimAsync();
                await RefreshTtlAsync();
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "⚠️ Redis latest-feed update failed for {Name}", media.Name);
            }
        }

        /// <summary>Removes an item from the latest-feed window so a deleted item is not served from cache.</summary>
        public async Task RemoveFromLatestAsync(string name)
        {
            if (string.IsNullOrEmpty(name))
                return;
            try
            {
                await _database.SortedSetRemoveAsync(FeedKey, name);
                await _database.HashDeleteAsync(ItemsKey, name);
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "⚠️ Redis latest-feed removal failed for {Name}", name);
            }
        }

        /// <summary>
        /// Rebuilds the latest-feed window authoritatively from Mongo (newest <c>MEDIA_CACHE_MAX_ITEMS</c>
        /// items). Run once at startup so the first requests are served from cache. Best-effort.
        /// </summary>
        public async Task WarmLatestAsync(CancellationToken cancellationToken = default)
        {
            try
            {
                var items = await _mongoDao.GetSavedMediaAsync(cancellationToken, null, ImageKind.ALL, "ALL",
                    _maxItems, null);

                await _database.KeyDeleteAsync(new RedisKey[] { FeedKey, ItemsKey });
                if (items.Count == 0)
                    return;

                var feedEntries = new List<SortedSetEntry>(items.Count);
                var itemEntries = new List<HashEntry>(items.Count);
                foreach (var item in items)
                {
                    if (string.IsNullOrEmpty(item.Name))
                        continue;
                    feedEntries.Add(new SortedSetEntry(item.Name, ToScore(item.LastTime)));
                    itemEntries.Add(new HashEntry(item.Name, JsonConvert.SerializeObject(item, SerializerSettings)));
                }

                await _database.HashSetAsync(ItemsKey, itemEntries.ToArray());
                await _database.SortedSetAddAsync(FeedKey, feedEntries.ToArray());
                await RefreshTtlAsync();
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "⚠️ Redis latest-feed warm-up failed");
            }
        }

        /// <summary>
        /// Returns the requested page from the cached window, or <c>null</c> if the cache cannot fully cover
        /// it (cold, cursor past the window, page runs off the tail, or a payload is missing) so the caller
        /// falls back to Mongo.
        /// </summary>
        private async Task<List<MediaWithComments>> TryServeFromCacheAsync(int limit, MediaCursor before)
        {
            try
            {
                var entries =
                    await _database.SortedSetRangeByRankWithScoresAsync(FeedKey, 0, -1, Order.Descending);
                if (entries.Length == 0)
                    return null;

                var start = 0;
                if (before != null)
                {
                    start = -1;
                    for (var i = 0; i < entries.Length; i++)
                    {
                        if (IsOlderThanCursor((long)entries[i].Score, entries[i].Element.ToString(), before))
                        {
                            start = i;
                            break;
                        }
                    }

                    if (start < 0)
                        return null; // cursor is older than everything cached → beyond the window
                }

                if (start + limit > entries.Length)
                    return null; // page would run past the cached tail → let Mongo serve it

                var names = new RedisValue[limit];
                for (var i = 0; i < limit; i++)
                    names[i] = entries[start + i].Element;

                var payloads = await _database.HashGetAsync(ItemsKey, names);
                var result = new List<MediaWithComments>(limit);
                foreach (var payload in payloads)
                {
                    if (payload.IsNullOrEmpty)
                        return null; // raced with a trim/removal → fall back rather than drop an item
                    result.Add(JsonConvert.DeserializeObject<MediaWithComments>(payload, SerializerSettings));
                }

                return result;
            }
            catch (Exception exception)
            {
                _logger.LogWarning(exception, "⚠️ Redis latest-feed read failed; serving from Mongo");
                return null;
            }
        }

        private async Task TrimAsync()
        {
            var count = await _database.SortedSetLengthAsync(FeedKey);
            if (count <= _maxItems)
                return;

            // Lowest scores (oldest) sit at the bottom ranks; drop them from the index first, then payloads.
            var removeCount = count - _maxItems;
            var stale = await _database.SortedSetRangeByRankAsync(FeedKey, 0, removeCount - 1);
            if (stale.Length == 0)
                return;

            await _database.SortedSetRemoveAsync(FeedKey, stale);
            await _database.HashDeleteAsync(ItemsKey, stale);
        }

        private async Task RefreshTtlAsync()
        {
            await _database.KeyExpireAsync(FeedKey, _ttl);
            await _database.KeyExpireAsync(ItemsKey, _ttl);
        }

        private static bool IsCanonicalFeed(TimeSpan? timeSpan, ImageKind imageKind, string forumId) =>
            timeSpan is null && imageKind == ImageKind.ALL &&
            (string.IsNullOrEmpty(forumId) || forumId == "ALL");

        private static bool IsOlderThanCursor(long score, string name, MediaCursor cursor)
        {
            var cursorScore = ToScore(cursor.LastTime);
            return score != cursorScore
                ? score < cursorScore
                : string.CompareOrdinal(name, cursor.Name) < 0;
        }

        // Unix milliseconds keeps the score within double's exact-integer range (DateTime.Ticks does not),
        // with media name as the tie-breaker — matching the (LastTime desc, Name desc) order used by Mongo.
        private static long ToScore(DateTime lastTime) =>
            new DateTimeOffset(DateTime.SpecifyKind(lastTime, DateTimeKind.Utc)).ToUnixTimeMilliseconds();
    }
}
