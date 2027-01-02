using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using MongoDB.Bson;
using MongoDB.Driver;
using SpectBackend.Constants;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Enums;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Services
{
    public class MongoDao : IMongoDao
    {
        // Matches the per-user compound index { comment.author.userId: 1, comment.time: -1, comment.disqusId: -1 }.
        private static readonly BsonDocument UserTimeDisqusIndexHint = new()
        {
            { "comment.author.userId", 1 }, { "comment.time", -1 }, { "comment.disqusId", -1 }
        };

        private readonly IMongoCollection<FirebaseRegistration> _firebaseRegistrations;
        private readonly IMongoCollection<Comment> _regorings;
        private readonly IMongoCollection<CommentWithMatch> _savedComments;
        private readonly IMongoCollection<Comment> _comments;
        private readonly IMongoCollection<MediaWithComments> _savedMedia;
        private readonly IMongoCollection<StatisticsEntry> _statistics;
        private readonly IMongoCollection<FullUserData> _users;
        private readonly IMongoCollection<UserData> _usersBase;
        private readonly IMongoCollection<UserForumAcivity> _usersForumActivity;
        private readonly IMongoCollection<WatchedForum> _watchedForums;
        private readonly IMongoCollection<SavedThread> _threads;
        private const string ThreadSearchIndexName = "t_-1_q_1";
        private readonly IMongoCollection<DisqusCredential> _robots;
        private readonly IMongoCollection<TimestampedVote> _votesWithTime;
        private readonly IMongoCollection<UserBackfillRun> _userBackfillRuns;
        private readonly IMongoCollection<SavedSearch> _savedSearches;
        private readonly IMongoCollection<BsonDocument> _containerMetrics;

        private static int ReadIntEnv(string name, int defaultValue, int minValue) =>
            int.TryParse(Environment.GetEnvironmentVariable(name), out var value) && value >= minValue
                ? value
                : defaultValue;

        public MongoDao()
        {
            var mongoHost = Environment.GetEnvironmentVariable("MONGO_HOST") ?? "localhost";
            var mongoPort = 27017;
            var configuredMongoPort = Environment.GetEnvironmentVariable("MONGO_PORT");
            if (int.TryParse(configuredMongoPort, out var parsedMongoPort) &&
                parsedMongoPort is > 0 and <= 65535)
            {
                mongoPort = parsedMongoPort;
            }
            // Every mongod connection costs ~1 MB of RAM outside the WiredTiger cache, and each replica of each
            // service has its own pool, so the driver defaults (max 100, idle 10 min) add up on a small container.
            MongoClientSettings mongoClientSettings = new MongoClientSettings
            {
                Server = new MongoServerAddress(mongoHost, mongoPort),
                ConnectTimeout = TimeSpan.FromSeconds(15),
                WaitQueueTimeout = TimeSpan.FromSeconds(10),
                ApplicationName = System.Reflection.Assembly.GetEntryAssembly()?.GetName().Name ?? "spect",
                MaxConnectionPoolSize = ReadIntEnv("MONGO_MAX_POOL_SIZE", 20, 1),
                MinConnectionPoolSize = ReadIntEnv("MONGO_MIN_POOL_SIZE", 0, 0),
                MaxConnecting = ReadIntEnv("MONGO_MAX_CONNECTING", 2, 1),
                MaxConnectionIdleTime = TimeSpan.FromSeconds(ReadIntEnv("MONGO_MAX_IDLE_SECONDS", 60, 1)),
            };
            IMongoClient client = new MongoClient(mongoClientSettings);
            var database = client.GetDatabase("disqus-finder-dotnet");
            _regorings = database.GetCollection<Comment>("regorings");
            _statistics = database.GetCollection<StatisticsEntry>("statistics");
            _savedComments = database.GetCollection<CommentWithMatch>("saved-comments");
            _comments = database.GetCollection<Comment>("comments-all");
            _firebaseRegistrations = database.GetCollection<FirebaseRegistration>("firebase-regs");
            _users = database.GetCollection<FullUserData>("users");
            _usersBase = database.GetCollection<UserData>("users");
            _usersForumActivity = database.GetCollection<UserForumAcivity>("users");
            _savedMedia = database.GetCollection<MediaWithComments>("saved-media-comments");
            _watchedForums = database.GetCollection<WatchedForum>("watched-forums");
            _threads = database.GetCollection<SavedThread>("threads");
            _robots = database.GetCollection<DisqusCredential>("robots");
            _votesWithTime = database.GetCollection<TimestampedVote>("votesWithTime");
            _userBackfillRuns = database.GetCollection<UserBackfillRun>("user_backfill_runs");
            // Written and indexed (collectedAt desc; serviceName, collectedAt desc) by spect-container-monitor.
            _containerMetrics = database.GetCollection<BsonDocument>("container_metrics");
                        // Collection, validator and indexes (ux_query_hash, ix_last_used_created) come from the mongosh setup
                        // script in docs/api/saved-searches.md, so they are not created here.
                        _savedSearches = database.GetCollection<SavedSearch>("saved_searches");
            // Uniqueness per (comment, voter) is enforced by the composite _id, so the only secondary index
            // is for the timeline query: "forum == X (optional) AND ts >= cutoff". A compound { f: 1, ts: 1 }
            // — equality prefix, then the time range — serves the forum-scoped slider (the primary pattern)
            // optimally. The rarer all-forums query (no forum predicate) can't use it as a bounded prefix and
            // falls back to a scan; results are time-sorted in memory either way. CreateOne is idempotent.
            _votesWithTime.Indexes.CreateOne(new CreateIndexModel<TimestampedVote>(
                Builders<TimestampedVote>.IndexKeys
                    .Ascending(v => v.ForumId)
                    .Ascending(v => v.Time)));

            // Per-thread votes for the thread's user activity.
            _votesWithTime.Indexes.CreateOne(new CreateIndexModel<TimestampedVote>(
                Builders<TimestampedVote>.IndexKeys.Ascending(v => v.ThreadId)));

            // Newest-first thread lists: walk the index and stop once `limit` matches are found.
            _threads.Indexes.CreateOne(new CreateIndexModel<SavedThread>(
                Builders<SavedThread>.IndexKeys.Descending(x => x.Created)));

            // Thread search: newest-first too, with the search text in the index key.
            _threads.Indexes.CreateOne(new CreateIndexModel<SavedThread>(
                Builders<SavedThread>.IndexKeys.Descending(x => x.Created).Ascending(x => x.SearchText),
                new CreateIndexOptions { Name = ThreadSearchIndexName }));

            // Forum statistics are read by time range (and sorted by time). A descending time index covers the
            // range and lets the ascending sort walk the index backwards.
            _statistics.Indexes.CreateOne(new CreateIndexModel<StatisticsEntry>(
                Builders<StatisticsEntry>.IndexKeys.Descending(x => x.Time)));

            // Chronology pages roots by (time, disqusId) desc within one thread, and $graphLookup walks replies by
            // parent id within that thread. Both are served by this prefix: thread, parent, time, disqusId.
                        _comments.Indexes.CreateOne(new CreateIndexModel<Comment>(
                Builders<Comment>.IndexKeys
                    .Ascending(x => x.ThreadBody.ThreadId)
                    .Ascending(x => x.ParentCommentId)
                    .Descending(x => x.CommentBody.Time)
                    .Descending(x => x.CommentBody.DisqusId)));

            // Time-only index for newest-first sorts and time-range filters on comments-all across all threads.
                        _comments.Indexes.CreateOne(new CreateIndexModel<Comment>(
                Builders<Comment>.IndexKeys.Descending(x => x.CommentBody.Time)));

            // Per-user comment history sorted newest-first by (time, disqusId): equality on the author, then the same
            // sort keys, so the sort is served by the index and a limit stops the scan early.
            _comments.Indexes.CreateOne(new CreateIndexModel<Comment>(
                Builders<Comment>.IndexKeys
                    .Ascending(x => x.CommentBody.Author.UserId)
                    .Descending(x => x.CommentBody.Time)
                    .Descending(x => x.CommentBody.DisqusId)));

            // Single-field author index: the per-user queries hint it by exact key shape, which the compound index above cannot satisfy.
            _comments.Indexes.CreateOne(new CreateIndexModel<Comment>(
                Builders<Comment>.IndexKeys.Ascending(x => x.CommentBody.Author.UserId)));

            // The comments with a geocoded place, a small part of the collection: partial indexes hold only those, so
            // the map queries never walk the others. The time and author indexes end in `forum`, which the forum filter
            // of the map page uses, and which keeps their key patterns apart from the full indexes above (MongoDB 4.4
            // does not take two indexes on the same keys that differ only in their filter).
            _comments.Indexes.CreateMany(new[]
            {
                new CreateIndexModel<Comment>(
                    Builders<Comment>.IndexKeys.Descending(x => x.CommentBody.Time).Ascending(x => x.ForumId),
                    new CreateIndexOptions<Comment>
                        { PartialFilterExpression = HasGeocodedPlace, Name = LocatedByTimeIndex }),
                new CreateIndexModel<Comment>(
                    Builders<Comment>.IndexKeys
                        .Ascending(x => x.CommentBody.Author.UserId)
                        .Descending(x => x.CommentBody.Time)
                        .Ascending(x => x.ForumId),
                    new CreateIndexOptions<Comment>
                        { PartialFilterExpression = HasGeocodedPlace, Name = LocatedByUserIndex }),
                new CreateIndexModel<Comment>(
                    Builders<Comment>.IndexKeys.Ascending(x => x.ThreadBody.ThreadId).Descending(x => x.CommentBody.Time),
                    new CreateIndexOptions<Comment>
                        { PartialFilterExpression = HasGeocodedPlace, Name = LocatedByThreadIndex }),
            });

                        // Snapshot ids are unique. The compound indexes also serve the single-field lookups by status and jobId,
                        // so no separate single-field indexes are created for them.
                        _userBackfillRuns.Indexes.CreateOne(new CreateIndexModel<UserBackfillRun>(
                            Builders<UserBackfillRun>.IndexKeys.Ascending(x => x.SnapshotId),
                            new CreateIndexOptions { Unique = true }));
                        _userBackfillRuns.Indexes.CreateOne(new CreateIndexModel<UserBackfillRun>(
                            Builders<UserBackfillRun>.IndexKeys.Ascending(x => x.Status).Descending(x => x.CreatedAt)));
                        _userBackfillRuns.Indexes.CreateOne(new CreateIndexModel<UserBackfillRun>(
                            Builders<UserBackfillRun>.IndexKeys.Ascending(x => x.JobId).Ascending(x => x.Status)));
                        _userBackfillRuns.Indexes.CreateOne(new CreateIndexModel<UserBackfillRun>(
                            Builders<UserBackfillRun>.IndexKeys.Ascending(x => x.Status).Ascending(x => x.CompletedAt)));
        }

        

        public async Task<IEnumerable<Comment>> GetLatestRegoringsAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan, string forumId = null, int limit = 100,
            int offset = 0)
        {
            var dateLimit = DateTime.Now.Subtract(timeSpan);
            var options = new FindOptions<Comment>();
            options.Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            if (limit != 0)
            {
                options.Limit = limit;
            }

            if (offset != 0)
            {
                options.Skip = offset;
            }

            var query = forumId == null
                ? _regorings.FindAsync(x => x.CommentBody.Time > dateLimit, options, cancellationToken)
                : _regorings.FindAsync(x => x.ForumId == forumId && x.CommentBody.Time > dateLimit,
                    options, cancellationToken);

            var queryResult = await query;
            return await queryResult.ToListAsync(cancellationToken);
        }

        public async Task<IAsyncCursor<Comment>> GetLatestRegoringsCursorAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan, string forumId = null, int limit = 100, int offset = 0)
        {
            var dateLimit = DateTime.Now.Subtract(timeSpan);
            var options = new FindOptions<Comment> { BatchSize = 1 };
            options.Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            if (limit != 0) options.Limit = limit;
            if (offset != 0) options.Skip = offset;
            return forumId == null
                ? await _regorings.FindAsync(x => x.CommentBody.Time > dateLimit, options, cancellationToken)
                : await _regorings.FindAsync(x => x.ForumId == forumId && x.CommentBody.Time > dateLimit,
                    options, cancellationToken);
        }

        private static FilterDefinition<Comment> ApplyChronologyCursor(FilterDefinition<Comment> filter,
            ChronologyCursor before)
        {
            if (before == null) return filter;
            var fb = Builders<Comment>.Filter;
            return fb.And(filter, fb.Or(
                fb.Lt(x => x.CommentBody.Time, before.Time),
                fb.And(fb.Eq(x => x.CommentBody.Time, before.Time),
                    fb.Lt(x => x.CommentBody.DisqusId, before.DisqusId))));
        }

        public Task<IAsyncCursor<Comment>> SearchCommentsCursored(
            CancellationToken cancellationToken,
            CommentSearchTextContains contains,
            ISet<string> userIds,
            ISet<string> forumIds,
            List<string> texts,
            int limit = 100,
            ChronologyCursor before = null,
            int batchSize = 1,
            CommentTextQuery textQuery = null) =>
            SearchCursored(_comments, true, cancellationToken, contains, userIds, forumIds, texts, limit, before,
                batchSize, textQuery);

        // Regorings are comments in their own collection, so the search is the same; only the index hints differ.
        public Task<IAsyncCursor<Comment>> SearchRegoringsCursored(
            CancellationToken cancellationToken,
            CommentSearchTextContains contains,
            ISet<string> userIds,
            ISet<string> forumIds,
            List<string> texts,
            int limit = 100,
            ChronologyCursor before = null,
            int batchSize = 1,
            CommentTextQuery textQuery = null) =>
            SearchCursored(_regorings, false, cancellationToken, contains, userIds, forumIds, texts, limit, before,
                batchSize, textQuery);

        private async Task<IAsyncCursor<Comment>> SearchCursored(
            IMongoCollection<Comment> collection,
            bool useCommentIndexes,
            CancellationToken cancellationToken,
            CommentSearchTextContains contains,
            ISet<string> userIds,
            ISet<string> forumIds,
            List<string> texts,
            int limit,
            ChronologyCursor before,
            int batchSize,
            CommentTextQuery textQuery)
        {
            var userSearchFilter = Builders<Comment>.Filter.In(x => x.CommentBody.Author.UserId, userIds);
            var textSearchFilters = texts.Select(text =>
                Builders<Comment>.Filter.Regex(y => y.CommentBody.Message.Raw, $"/{text}/is"));
            FilterDefinition<Comment> textFilter = null;
            if (texts.Any())
            {
                textFilter = contains == CommentSearchTextContains.AND
                    ? Builders<Comment>.Filter.And(textSearchFilters)
                    : Builders<Comment>.Filter.Or(textSearchFilters);
            }

            // The query is validated and normalised by CommentTextQuery.TryCreate before it gets here.
            if (textQuery != null)
            {
                textFilter = textFilter == null
                    ? textQuery.ToFilter()
                    : Builders<Comment>.Filter.And(textFilter, textQuery.ToFilter());
            }

            var hasText = textFilter != null;
            FilterDefinition<Comment> filter;
            if (!hasText && userIds.Any())
            {
                filter = userSearchFilter;
            }
            else if (hasText && !userIds.Any())
            {
                filter = textFilter;
            }
            else if (hasText && userIds.Any())
            {
                filter = Builders<Comment>.Filter.And(userSearchFilter, textFilter);
            }
            else
            {
                // No text and no author: the newest comments, of the given forums (filter added below) or of all
                // forums. The { comment.time: -1 } hint walks newest-first and the limit stops the scan early.
                filter = Builders<Comment>.Filter.Empty;
            }

            if (forumIds.Any())
            {
                var forumFilter = Builders<Comment>.Filter.In(x => x.ForumId, forumIds);
                filter = Builders<Comment>.Filter.And(forumFilter, filter);
            }

            if (before != null) filter = ApplyChronologyCursor(filter, before);

            var findOptions = new FindOptions<Comment>();
            if (limit != 0) findOptions.Limit = limit;
            if (batchSize != 0) findOptions.BatchSize = batchSize;
            findOptions.Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time)
                .Descending(x => x.CommentBody.DisqusId);
            findOptions.AllowDiskUse = true;
            // The unanchored case-insensitive regex can't use an index, so the hint pins the index that bounds the
            // scan: with users, the per-user index reads only their comments already in (time, disqusId) order;
            // without users, { comment.time: -1 } reads the time range.
            // The regorings collection is small and has no such indexes, so it gets no hint.
            if (useCommentIndexes)
            {
                findOptions.Hint = userIds.Any() ? UserTimeDisqusIndexHint : new BsonDocument("comment.time", -1);
            }

            return await collection.FindAsync(filter, findOptions, cancellationToken);
        }

        private Task<IAsyncCursor<Comment>> GetAllCommentsCursoredAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan)
        {
            var filter = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now.Subtract(timeSpan));
            var findOptions = new FindOptions<Comment> { BatchSize = 5 };
            return _comments.FindAsync(filter, findOptions, cancellationToken);
        }

        public IAsyncCursor<Comment> GetAllCommentsMatchesAsync(ISet<string> keywords, bool containsAll = false)
        {
            var filterDefinitions = keywords.Select(x =>
                Builders<Comment>.Filter.Regex(y => y.CommentBody.Message.Raw, $"/{x}/is"));
            var filter = containsAll
                ? Builders<Comment>.Filter.And(filterDefinitions)
                : Builders<Comment>.Filter.Or(filterDefinitions);
            return _comments
                .Find(filter).SortByDescending(x => x.CommentBody.Time).ToCursor();
        }


        public async Task<List<Comment>> GetRegoringsByUserAsync(CancellationToken cancellationToken, string userId)
        {
            var options = new FindOptions<Comment>();
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            options.Sort = sort;
            var query = await _regorings.FindAsync(x => x.CommentBody.Author.UserId == userId, options,
                cancellationToken);
            return query.ToList();
        }

        public async Task<IAsyncCursor<Comment>> GetRegoringsByUserCursorAsync(CancellationToken cancellationToken,
            string userId)
        {
            var options = new FindOptions<Comment> { BatchSize = 1 };
            options.Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            return await _regorings.FindAsync(x => x.CommentBody.Author.UserId == userId, options,
                cancellationToken);
        }

        public async Task<IAsyncCursor<Comment>> GetLastCommentsForUserCursorAsync(
            CancellationToken cancellationToken, string userId, TimeSpan window, ChronologyCursor before = null)
        {
            var (filter, options) = BuildLastCommentsForUserQuery<Comment>(userId, window, before, null, 1);
            return await _comments.FindAsync(filter, options, cancellationToken);
        }

        public async Task<IAsyncCursor<string>> GetLastCommentMessagesForUserCursorAsync(
            CancellationToken cancellationToken, string userId, TimeSpan window)
        {
            var (filter, options) = BuildLastCommentsForUserQuery(userId, window, null,
                Builders<Comment>.Projection.Expression(x => x.CommentBody.Message.Raw), 1000);
            return await _comments.FindAsync(filter, options, cancellationToken);
        }

        private static (FilterDefinition<Comment> Filter, FindOptions<Comment, TProjection> Options)
            BuildLastCommentsForUserQuery<TProjection>(string userId, TimeSpan window, ChronologyCursor before,
                ProjectionDefinition<Comment, TProjection> projection, int batchSize)
        {
            var fb = Builders<Comment>.Filter;
            // comment.time is UTC. The window is always applied so the query stays a bounded range scan.
            FilterDefinition<Comment> filter = fb.And(
                fb.Eq(x => x.CommentBody.Author.UserId, userId),
                fb.Gte(x => x.CommentBody.Time, DateTime.UtcNow - window));
            filter = ApplyChronologyCursor(filter, before);

            var options = new FindOptions<Comment, TProjection>
            {
                BatchSize = batchSize,
                Projection = projection,
                Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time)
                    .Descending(x => x.CommentBody.DisqusId),
                Hint = UserTimeDisqusIndexHint,
                AllowDiskUse = true
            };
            return (filter, options);
        }

        public async Task<List<StatisticsEntry>> GetForumStatisticsAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan)
        {
            var oldestPossible = DateTime.Now.Subtract(timeSpan);
            var options = new FindOptions<StatisticsEntry>
                { Sort = Builders<StatisticsEntry>.Sort.Ascending(x => x.Time) };
            var filter = Builders<StatisticsEntry>.Filter.And(
                Builders<StatisticsEntry>.Filter.Eq(x => x.StatType, StatisticsType.OVERALL),
                Builders<StatisticsEntry>.Filter.Gte(x => x.Time, oldestPossible)
            );
            return await (await _statistics.FindAsync(filter, options, cancellationToken)).ToListAsync(
                cancellationToken);
        }


        public async Task<List<MediaWithComments>> GetSavedMediaAsync(CancellationToken cancellationToken,
            TimeSpan? timeSpan, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL", int limit = 0,
            MediaCursor before = null)
        {
            var (filter, findOptions) = BuildRecentMediaQuery(timeSpan, imageKind, forumId, limit, before);
            using var cursor = await _savedMedia.FindAsync(filter, findOptions, cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        private const int StreamBatchSize = 20;

        private static (FilterDefinition<MediaWithComments>, FindOptions<MediaWithComments>) BuildRecentMediaQuery(
            TimeSpan? timeSpan, ImageKind imageKind, string forumId, int limit, MediaCursor before,
            string userId = null)
        {
            var fb = Builders<MediaWithComments>.Filter;
            var filters = new List<FilterDefinition<MediaWithComments>>();

            if (timeSpan.HasValue)
                filters.Add(fb.Gte(x => x.LastTime, DateTime.Now.Subtract(timeSpan.Value)));
            if (userId != null)
                filters.Add(fb.AnyEq(x => x.UsersPostedThis, userId));

            if (before != null)
                filters.Add(fb.Or(
                    fb.Lt(x => x.LastTime, before.LastTime),
                    fb.And(fb.Eq(x => x.LastTime, before.LastTime), fb.Lt(x => x.Name, before.Name))));
            if (imageKind != ImageKind.ALL)
                filters.Add(fb.Eq(x => x.IsAnimated, imageKind == ImageKind.ANIMATED));
            if (!string.IsNullOrEmpty(forumId) && forumId != "ALL")
                filters.Add(fb.Eq(x => x.LastForum, forumId));

            var findOptions = new FindOptions<MediaWithComments>
            {
                Sort = Builders<MediaWithComments>.Sort
                    .Descending(x => x.LastTime).Descending(x => x.Name)
            };
            if (limit > 0)
                findOptions.Limit = limit;

            return (filters.Count == 0 ? FilterDefinition<MediaWithComments>.Empty : fb.And(filters), findOptions);
        }

        public async IAsyncEnumerable<MediaWithComments> GetSavedMediaStreamAsync(
            [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken,
            TimeSpan? timeSpan, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, MediaCursor before = null)
        {
            var (filter, findOptions) = BuildRecentMediaQuery(timeSpan, imageKind, forumId, limit, before);
            findOptions.BatchSize = StreamBatchSize;
            using var cursor = await _savedMedia.FindAsync(filter, findOptions, cancellationToken);
            while (await cursor.MoveNextAsync(cancellationToken))
                foreach (var item in cursor.Current)
                    yield return item;
        }

        public async Task RemoveSavedMediaAsync(string name, CancellationToken cancellationToken)
        {
            await _savedMedia.DeleteOneAsync(media => media.Name == name, cancellationToken);
        }

        public async Task<List<MediaWithComments>> GetSavedMediaByUserIdAsync(CancellationToken cancellationToken,
            string userId, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL", int limit = 0,
            MediaCursor before = null)
        {
            var (filter, findOptions) = BuildRecentMediaQuery(null, imageKind, forumId, limit, before, userId);
            using var cursor = await _savedMedia.FindAsync(filter, findOptions, cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        public async IAsyncEnumerable<MediaWithComments> GetSavedMediaByUserIdStreamAsync(
            [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken,
            string userId, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL",
            int limit = 0, MediaCursor before = null)
        {
            var (filter, findOptions) = BuildRecentMediaQuery(null, imageKind, forumId, limit, before, userId);
            findOptions.BatchSize = StreamBatchSize;
            using var cursor = await _savedMedia.FindAsync(filter, findOptions, cancellationToken);
            while (await cursor.MoveNextAsync(cancellationToken))
                foreach (var item in cursor.Current)
                    yield return item;
        }

        public async Task<MediaWithComments> GetSavedMediaByIdAsync(string name, CancellationToken cancellationToken = default)
        {
            return await _savedMedia.Find(x => x.Name == name).FirstOrDefaultAsync(cancellationToken);
        }

        public async Task<List<FirebaseRegistration>> GetFirebaseRegistrationsAsync(CancellationToken cancellationToken)
        {
            var options = new FindOptions<FirebaseRegistration>();
            var sort = Builders<FirebaseRegistration>.Sort.Descending(x => x.LastSeen);
            options.Sort = sort;
            var query =
                await _firebaseRegistrations.FindAsync(x => true, options, cancellationToken);
            return query.ToList();
        }

        public async Task<FirebaseRegistration> GetFirebaseRegistrationAsync(CancellationToken cancellationToken,
            string regId)
        {
            return await _firebaseRegistrations.Find(x => x.RegistrationId == regId).FirstOrDefaultAsync(cancellationToken);
        }

        public async Task UpsertFirebaseRegistrationAsync(CancellationToken cancellationToken,
            FirebaseRegistration registration)
        {
            try
            {
                var filter =
                    Builders<FirebaseRegistration>.Filter.Eq(r => r.RegistrationId, registration.RegistrationId);
                var options = new ReplaceOptions { IsUpsert = true };
                await _firebaseRegistrations.ReplaceOneAsync(filter, options: options, replacement: registration,
                    cancellationToken: cancellationToken);
            }
            catch (Exception)
            {
                throw new Exception("Firebase Registration not found!");
            }
        }

        public async Task<FirebaseCheckResponse> TouchFirebaseRegistrationAsync(CancellationToken cancellationToken,
            string regId)
        {
            var registration = await GetFirebaseRegistrationAsync(cancellationToken, regId);
            if (registration != null)
            {
                var oldTime = registration.LastSeen;
                registration.LastSeen = DateTime.Now;
                var filter =
                    Builders<FirebaseRegistration>.Filter.Eq(r => r.RegistrationId, registration.RegistrationId);
                var options = new ReplaceOptions() { IsUpsert = true };
                await _firebaseRegistrations.ReplaceOneAsync(filter, options: options, replacement: registration,
                    cancellationToken: cancellationToken);
                return new FirebaseCheckResponse { Exists = true, LastTouch = oldTime };
            }

            return new FirebaseCheckResponse { Exists = false, LastTouch = null };
        }

        public async Task RemoveFirebaseRegistrationAsync(CancellationToken cancellationToken, string regId)
        {
            await _firebaseRegistrations.DeleteOneAsync(x => x.RegistrationId == regId,
                cancellationToken);
        }

        public async Task SaveCommentToRegoringsAsync(Comment comment)
        {
            try
            {
                await _regorings.InsertOneAsync(comment);
            }
            catch (Exception)
            {
                // ignored
            }
        }

        public async Task SetCommentImagesAsync(string disqusId, IEnumerable<MediaWithComments> images)
        {
            var filter = Builders<Comment>.Filter.Eq(c => c.CommentBody.DisqusId, disqusId);
            var update = Builders<Comment>.Update.Set(c => c.Images, images.ToList());
            await Task.WhenAll(
                _comments.UpdateOneAsync(filter, update),
                _regorings.UpdateOneAsync(filter, update));
        }


        public async Task SaveCommentAsync(Comment comment)
        {
            try
            {
                await _comments.InsertOneAsync(comment);
            }
            catch (Exception)
            {
                // ignored
            }
        }

        public async Task SaveMatchedCommentAsync(CommentWithMatch commentWithMatch)
        {
            try
            {
                await _savedComments.InsertOneAsync(commentWithMatch);
            }
            catch (Exception)
            {
                // ignored
            }
        }

        public async Task PushForumStatAsync(StatisticsEntry statisticsEntry)
        {
            var filterDefinitions = new List<FilterDefinition<StatisticsEntry>>();
            filterDefinitions.Add(new FilterDefinitionBuilder<StatisticsEntry>().Eq(x => x.Time, statisticsEntry.Time));
            filterDefinitions.Add(
                new FilterDefinitionBuilder<StatisticsEntry>().Eq(x => x.StatType, statisticsEntry.StatType));
            filterDefinitions.Add(
                new FilterDefinitionBuilder<StatisticsEntry>().Eq(x => x.WatchRuleId, statisticsEntry.WatchRuleId));

            var allFilterDefs = new FilterDefinitionBuilder<StatisticsEntry>().And(filterDefinitions);

            var updateDefinitions = new List<UpdateDefinition<StatisticsEntry>>();
            foreach (var entry in statisticsEntry.Entries)
            {
                var ud = new UpdateDefinitionBuilder<StatisticsEntry>().Inc($"entries.{entry.Key}", entry.Value);
                updateDefinitions.Add(ud);
            }

            var allUpdateDefs = new UpdateDefinitionBuilder<StatisticsEntry>().Combine(updateDefinitions);
            await _statistics.UpdateOneAsync(allFilterDefs, allUpdateDefs, new UpdateOptions { IsUpsert = true });
        }

        public async Task<MediaWithComments> AddSavedMediaAsync(CancellationToken cancellationToken, MediaWithComments mediaWithComments,
            Comment comment)
        {
            var newSavedComment = comment.Clone();
            var comments = new List<Comment>(mediaWithComments.Comments);
            comments.Add(newSavedComment);
            newSavedComment.Id = ObjectId.Empty;
            var filter = Builders<MediaWithComments>.Filter.Eq(s => s.Name, mediaWithComments.Name);
            var update = Builders<MediaWithComments>.Update
                .AddToSetEach(p => p.Comments, comments)
                .AddToSet(m => m.UsersPostedThis, comment.CommentBody.Author.UserId)
                .Set(x => x.LastTime, mediaWithComments.LastTime)
                .Set(x => x.IsAnimated, mediaWithComments.IsAnimated)
                .Set(x => x.Author, mediaWithComments.Author)
                .Set(x => x.Extension, mediaWithComments.Extension)
                .Set(x => x.Name, mediaWithComments.Name)
                .Set(x => x.Version, mediaWithComments.Version)
                .Set(x => x.Checksum, mediaWithComments.Checksum)
                .Set(x => x.Path, mediaWithComments.Path)
                .Set(x => x.Extension, mediaWithComments.Extension)
                .Set(x => x.MediaInfo, mediaWithComments.MediaInfo)
                .Set(x => x.LastForum, mediaWithComments.LastForum)
                .Set(x => x.Size, mediaWithComments.Size);
            var options = new FindOneAndUpdateOptions<MediaWithComments>
            {
                IsUpsert = true,
                ReturnDocument = ReturnDocument.After
            };
            return await _savedMedia.FindOneAndUpdateAsync(filter, update, options, cancellationToken);
        }

        public async Task<List<Comment>> GetRecentCommentsAsync(CancellationToken cancellationToken)
        {
            var timeFilter =
                Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now - TimeSpan.FromMinutes(10));
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            var options = new FindOptions<Comment> { Sort = sort };
            var query = await _comments.FindAsync(timeFilter, options, cancellationToken);
            return await query.ToListAsync(cancellationToken);
        }


        public async Task<List<WatchedForum>> GetAllWatchedForumsAsync(CancellationToken cancellationToken = default)
        {
            var res = await _watchedForums.FindAsync(x => true, cancellationToken: cancellationToken);
            return await res.ToListAsync(cancellationToken);
        }

        public async Task<List<WatchedForum>> GetActiveWatchedForumsAsync(CancellationToken cancellationToken = default)
        {
            return await (await _watchedForums.FindAsync(x => !x.Deactivated, cancellationToken: cancellationToken))
                .ToListAsync(cancellationToken);
        }

        public async Task<WatchedForum> GetWatchedForumAsync(string disqusId, CancellationToken cancellationToken = default)
        {
            return await (await _watchedForums.FindAsync(x => x.DisqusID == disqusId,
                cancellationToken: cancellationToken)).FirstOrDefaultAsync(cancellationToken);
        }

        public async Task UpsertWatchedForumAsync(WatchedForum watchedForum)
        {
            var filter = Builders<WatchedForum>.Filter.Eq(x => x.DisqusID, watchedForum.DisqusID);
            await _watchedForums.ReplaceOneAsync(filter, watchedForum, new ReplaceOptions { IsUpsert = true });
        }

        public async Task DeleteWatchedForumAsync(string disqusId)
        {
            await _watchedForums.DeleteOneAsync(x => x.DisqusID == disqusId);
        }

        public async Task<List<UserBackfillRun>> GetOutdatedUsersSnapshotsAsync(
            CancellationToken cancellationToken, string status, string jobId, int limit, int offset)
        {
            var filterBuilder = Builders<UserBackfillRun>.Filter;
            var filter = filterBuilder.Empty;
            if (!string.IsNullOrEmpty(status))
            {
                filter &= filterBuilder.Eq(x => x.Status, status);
            }
            if (!string.IsNullOrEmpty(jobId))
            {
                filter &= filterBuilder.Eq(x => x.JobId, jobId);
            }

            var options = new FindOptions<UserBackfillRun>
            {
                Sort = Builders<UserBackfillRun>.Sort.Descending(x => x.CreatedAt),
                Skip = offset,
                Limit = limit,
                Projection = Builders<UserBackfillRun>.Projection.Exclude("userIds"),
            };
            using var cursor = await _userBackfillRuns.FindAsync(filter, options, cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        public async Task<UserBackfillRun> GetOutdatedUsersSnapshotAsync(CancellationToken cancellationToken,
            string snapshotId)
        {
            var options = new FindOptions<UserBackfillRun>
            {
                Limit = 1,
                Projection = Builders<UserBackfillRun>.Projection.Exclude("userIds"),
            };
            using var cursor = await _userBackfillRuns.FindAsync(x => x.SnapshotId == snapshotId, options,
                cancellationToken);
            return await cursor.FirstOrDefaultAsync(cancellationToken);
        }

        public async Task DeactivateWatchedForumAsync(string disqusId)
        {
            var filter = Builders<WatchedForum>.Filter.Eq(x => x.DisqusID, disqusId);
            var update = Builders<WatchedForum>.Update.Set(x => x.Deactivated, true);
            await _watchedForums.FindOneAndUpdateAsync(filter, update);
        }

        public async Task SetWatchedForumAiPipelineStepAsync(string disqusId, string step, bool enabled)
        {
            var filter = Builders<WatchedForum>.Filter.Eq(x => x.DisqusID, disqusId);
            // The step names are checked by the caller against AiPipelineFlags.Steps.
            var update = Builders<WatchedForum>.Update.Set($"aiPipeline.{step}", enabled);
            await _watchedForums.UpdateOneAsync(filter, update);
        }

        public async Task ActivateWatchedForumAsync(string disqusId)
        {
            var filter = Builders<WatchedForum>.Filter.Eq(x => x.DisqusID, disqusId);
            var update = Builders<WatchedForum>.Update.Set(x => x.Deactivated, false);
            await _watchedForums.FindOneAndUpdateAsync(filter, update);
        }

        // Most recently used first; never-used searches (lastUsedAt null) sort last, newest saved first.
        public async Task<List<SavedSearch>> GetSavedSearchesAsync(int limit, CancellationToken cancellationToken = default)
        {
            return await _savedSearches.Find(FilterDefinition<SavedSearch>.Empty)
                .Sort(Builders<SavedSearch>.Sort.Descending(x => x.LastUsedAt).Descending(x => x.CreatedAt))
                .Limit(limit)
                .ToListAsync(cancellationToken);
        }

        public async Task<long> CountSavedSearchesAsync(CancellationToken cancellationToken = default)
        {
            return await _savedSearches.CountDocumentsAsync(FilterDefinition<SavedSearch>.Empty,
                cancellationToken: cancellationToken);
        }

        public async Task<SavedSearch> GetSavedSearchByQueryHashAsync(string queryHash,
            CancellationToken cancellationToken = default)
        {
            return await _savedSearches.Find(x => x.QueryHash == queryHash).FirstOrDefaultAsync(cancellationToken);
        }

        // Returns false when a saved search with the same queryHash exists (unique index ux_query_hash).
        public async Task<bool> TryInsertSavedSearchAsync(SavedSearch savedSearch,
            CancellationToken cancellationToken = default)
        {
            try
            {
                await _savedSearches.InsertOneAsync(savedSearch, cancellationToken: cancellationToken);
                return true;
            }
            catch (MongoWriteException e) when (e.WriteError.Category == ServerErrorCategory.DuplicateKey)
            {
                return false;
            }
        }

        public async Task DeleteSavedSearchAsync(ObjectId id, CancellationToken cancellationToken = default)
        {
            await _savedSearches.DeleteOneAsync(x => x.Id == id, cancellationToken);
        }

        public async Task<bool> RecordSavedSearchUseAsync(ObjectId id, DateTime usedAt,
            CancellationToken cancellationToken = default)
        {
            var update = Builders<SavedSearch>.Update
                .Set(x => x.LastUsedAt, usedAt)
                .Inc(x => x.UseCount, 1);
            var result = await _savedSearches.UpdateOneAsync(x => x.Id == id, update,
                cancellationToken: cancellationToken);
            return result.MatchedCount > 0;
        }

        public async Task<List<Comment>> GetUserCommentsForHourAsync(CancellationToken cancellationToken,
            ISet<string> userIds,
            DateTime dateTime,
            string forumId = null)
        {
            var starting = new DateTime(dateTime.Year, dateTime.Month, dateTime.Day, dateTime.Hour, 0, 0);
            var end = starting.AddHours(1);
            var filters = new List<FilterDefinition<CommentWithMatch>>
            {
                Builders<CommentWithMatch>.Filter.Eq(x => x.MatchInformation.MatchType, MatchType.USER),
                Builders<CommentWithMatch>.Filter.In(x => x.CommentBody.Author.UserId, userIds)
            };
            filters.Add(Builders<CommentWithMatch>.Filter.Gte(x => x.CommentBody.Time, starting));
            filters.Add(Builders<CommentWithMatch>.Filter.Lt(x => x.CommentBody.Time, end));
            if (forumId != null) filters.Add(Builders<CommentWithMatch>.Filter.Eq(x => x.ForumId, forumId));

            var query = Builders<CommentWithMatch>.Filter.And(filters);
            var options = new FindOptions<CommentWithMatch>();
            var sort = Builders<CommentWithMatch>.Sort.Descending(
                x => x.CommentBody.Time
            );
            options.Sort = sort;
            var res = await _savedComments.FindAsync(query, options, cancellationToken);
            var list = await res.ToListAsync(cancellationToken);
            return list.Select(i => (Comment)i).ToList();
        }

        public async Task<List<Comment>> GetUserCommentsForHourFromAllCommentsAsync(CancellationToken cancellationToken,
            ISet<string> userIds,
            DateTime dateTime,
            string forumId = null)
        {
            var starting = new DateTime(dateTime.Year, dateTime.Month, dateTime.Day, dateTime.Hour, 0, 0);
            var end = starting.AddHours(1);
            var filters = new List<FilterDefinition<Comment>>
            {
                Builders<Comment>.Filter.In(x => x.CommentBody.Author.UserId, userIds),
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, starting),
                Builders<Comment>.Filter.Lt(x => x.CommentBody.Time, end)
            };
            if (forumId != null) filters.Add(Builders<Comment>.Filter.Eq(x => x.ForumId, forumId));

            var query = Builders<Comment>.Filter.And(filters);
            var options = new FindOptions<Comment>();
            var sort = Builders<Comment>.Sort.Descending(
                x => x.CommentBody.Time
            );
            options.Sort = sort;
                            var res = await _comments.FindAsync(query, options, cancellationToken);
            return await res.ToListAsync(cancellationToken);
        }

        public async Task<FullUserData> FindUserAsync(string userId, CancellationToken cancellationToken = default)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            return await _users.Find(filter).FirstOrDefaultAsync(cancellationToken);
        }

        public async Task<IEnumerable<FullUserData>> GetUsersUnderLabelAsync(string label,
            CancellationToken cancellationToken = default)
        {
            var query = Builders<FullUserData>.Filter.Eq(x => x.Label, label);
            return await _users.Find(query).ToListAsync(cancellationToken);
        }

        public async Task SaveThreadAsync(SavedThread savedThread)
        {
            savedThread.SearchText = $"{savedThread.CleanTitle}\n{savedThread.Slug}";
            await _threads.ReplaceOneAsync(x => x.ThreadId == savedThread.ThreadId, savedThread,
                options: new ReplaceOptions { IsUpsert = true });
        }

        public async Task UpdateThreadLastPushAsync(string threadId, DateTime lastPush)
        {
            var filter = Builders<SavedThread>.Filter.Eq(s => s.ThreadId, threadId);
            var update = Builders<SavedThread>.Update
                .Set(x => x.LastPush, lastPush)
                .Inc(x => x.CommentCount, 1);
            await _threads.UpdateOneAsync(filter, update, new UpdateOptions { IsUpsert = false });
        }

        public async Task IncrementThreadStatsAsync(string threadId, DateTime time, int comments, int votes)
        {
            if (string.IsNullOrEmpty(threadId) || (comments == 0 && votes == 0)) return;

            // $inc creates the missing "st.<bucket>" sub-document on first write, so a single atomic update
            // covers both the new-bucket and existing-bucket cases without a read.
            var key = ThreadStatBucket.KeyFor(time);
            var filter = Builders<SavedThread>.Filter.Eq(s => s.ThreadId, threadId);
            var updates = new List<UpdateDefinition<SavedThread>>();
            if (comments != 0) updates.Add(Builders<SavedThread>.Update.Inc($"st.{key}.c", comments));
            if (votes != 0) updates.Add(Builders<SavedThread>.Update.Inc($"st.{key}.v", votes));
            var update = Builders<SavedThread>.Update.Combine(updates);

            await _threads.UpdateOneAsync(filter, update, new UpdateOptions { IsUpsert = false });
        }

        public async Task<SavedThread> GetThreadAsync(string threadId, CancellationToken cancellationToken = default)
        {
            return await _threads.Find(t => t.ThreadId == threadId).FirstOrDefaultAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetThreadCommentActivityAsync(string threadId,
            CancellationToken cancellationToken = default)
        {
            var projection = Builders<Comment>.Projection
                .Include(x => x.ParentCommentId)
                .Include(x => x.CommentBody.DisqusId)
                .Include(x => x.CommentBody.Time)
                .Include(x => x.CommentBody.Author);
            return await _comments.Find(Builders<Comment>.Filter.Eq(x => x.ThreadBody.ThreadId, threadId))
                .Project<Comment>(projection)
                .ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetThreadLocatedCommentsAsync(string threadId, int? minZoom = null,
            CancellationToken cancellationToken = default)
        {
            var filter = Builders<Comment>.Filter.Eq(x => x.ThreadBody.ThreadId, threadId) & HasGeocodedPlace &
                         PreciseEnough(minZoom);
            var comments = await _comments.Find(filter, new FindOptions { Hint = LocatedByThreadIndex })
                .SortByDescending(x => x.CommentBody.Time)
                .ToListAsync(cancellationToken);
            return KeepPreciseEnough(comments, minZoom);
        }

        public async Task<List<Comment>> GetLocatedCommentsAsync(IReadOnlyCollection<string> forumIds, DateTime from,
            int limit, int? minZoom = null, CancellationToken cancellationToken = default)
        {
            // The partial time index serves the range and the sort, and filters the forums on its keys; the
            // precision is checked on the documents it finds.
            var filter = Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, from) & HasGeocodedPlace &
                         PreciseEnough(minZoom);
            if (forumIds.Count > 0)
            {
                filter &= Builders<Comment>.Filter.In(x => x.ForumId, forumIds);
            }

            var comments = await _comments.Find(filter, new FindOptions { Hint = LocatedByTimeIndex })
                .SortByDescending(x => x.CommentBody.Time)
                .Limit(limit)
                .ToListAsync(cancellationToken);
            return KeepPreciseEnough(comments, minZoom);
        }

        public async Task<List<Comment>> GetUserLocatedCommentsAsync(string userId, int limit, int? minZoom = null,
            CancellationToken cancellationToken = default)
        {
            var filter = Builders<Comment>.Filter.Eq(x => x.CommentBody.Author.UserId, userId) & HasGeocodedPlace &
                         PreciseEnough(minZoom);
            var comments = await _comments.Find(filter, new FindOptions { Hint = LocatedByUserIndex })
                .SortByDescending(x => x.CommentBody.Time)
                .Limit(limit)
                .ToListAsync(cancellationToken);
            return KeepPreciseEnough(comments, minZoom);
        }

        /// <summary>
        /// A place of the comment is at least as precise as <paramref name="minZoom"/>: geocoded, not approximate,
        /// with a zoom of at least that. Empty (every comment) for null or 0. Added next to
        /// <see cref="HasGeocodedPlace"/>, which must stay as it is for the partial indexes.
        /// </summary>
        private static FilterDefinition<Comment> PreciseEnough(int? minZoom)
        {
            if (minZoom is not > 0)
            {
                return Builders<Comment>.Filter.Empty;
            }

            return new BsonDocument("geo.places", new BsonDocument("$elemMatch", new BsonDocument
            {
                { "geocoded.lat", new BsonDocument("$type", "number") },
                { "approximate", new BsonDocument("$ne", true) },
                { "zoom", new BsonDocument("$gte", minZoom.Value) },
            }));
        }

        /// <summary>Leaves out of each comment's <c>geo.places</c> the places less precise than <paramref name="minZoom"/>.</summary>
        private static List<Comment> KeepPreciseEnough(List<Comment> comments, int? minZoom)
        {
            if (minZoom is not > 0)
            {
                return comments;
            }

            foreach (var geo in comments.Select(c => c.Geo).Where(g => g?.Places is not null))
            {
                geo.Places = geo.Places
                    .Where(p => p.Geocoded is not null && !p.Approximate && p.Zoom >= minZoom.Value)
                    .ToList();
            }

            return comments;
        }

        private const string LocatedByTimeIndex = "geo_located_time_forum";
        private const string LocatedByUserIndex = "geo_located_user_time_forum";
        private const string LocatedByThreadIndex = "geo_located_thread_time";

        /// <summary>
        /// At least one place of the comment's <c>geo</c> was found by the geocoder. The same expression filters the
        /// partial indexes above: the queries must state it exactly like this to be served by them.
        /// </summary>
        private static readonly FilterDefinition<Comment> HasGeocodedPlace =
            new BsonDocument("geo.places.geocoded.lat", new BsonDocument("$type", "number"));

        public async Task<List<TimestampedVote>> GetThreadVotesAsync(string threadId,
            CancellationToken cancellationToken = default)
        {
            return await _votesWithTime.Find(v => v.ThreadId == threadId).ToListAsync(cancellationToken);
        }

        // Thread list/search responses never need the per-bucket stats map (it grows by up to 144 entries a
        // day per thread); GetThreadAsync returns the full document for the stats endpoint.
        private static readonly ProjectionDefinition<SavedThread, SavedThread> ThreadListProjection =
            Builders<SavedThread>.Projection.Combine(
                Builders<SavedThread>.Projection.Exclude(x => x.Stats),
                Builders<SavedThread>.Projection.Exclude(x => x.SearchText));

        public async Task<List<SavedThread>> SearchThreadAsync(string searchString, int limit = 100,
            CancellationToken cancellationToken = default)
        {
            var result = await _threads.FindAsync(BuildThreadSearchFilter(searchString, DateTime.UnixEpoch),
                ThreadSearchOptions(limit), cancellationToken);

            return await result.ToListAsync(cancellationToken);
        }

        public async Task<IAsyncCursor<SavedThread>> SearchThreadCursorAsync(string searchString, int limit = 100,
            CancellationToken cancellationToken = default)
        {
            // BatchSize 1 so each match is sent as soon as Mongo finds it instead of waiting for a full batch.
            return await _threads.FindAsync(BuildThreadSearchFilter(searchString, DateTime.UnixEpoch),
                ThreadSearchOptions(limit, batchSize: 1), cancellationToken);
        }

        private FindOptions<SavedThread> ThreadSearchOptions(int limit, int? batchSize = null) => new()
        {
            Sort = Builders<SavedThread>.Sort.Descending(x => x.Created),
            Limit = limit,
            BatchSize = batchSize,
            Projection = ThreadListProjection,
            // Without the hint the planner may walk { t: -1 } and read every document to run the regex.
            Hint = ThreadSearchIndexName
        };

        // The regex runs on the index keys, so only matching threads are read. That needs the single search text
        // field: MongoDB 4.4 does not apply an $or over the title and the slug to index keys.
        private static FilterDefinition<SavedThread> BuildThreadSearchFilter(string searchString, DateTime since)
        {
            var filter = Builders<SavedThread>.Filter;
            // "m" keeps ^ and $ matching at the ends of both the title and the slug.
            return filter.And(
                filter.Gte(x => x.Created, since),
                filter.Regex(x => x.SearchText, new BsonRegularExpression($"/{searchString}/im")));
        }

        public async Task<List<SavedThread>> GetLastThreadsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            int limit = 100)
        {
            var gte =
                Builders<SavedThread>.Filter.Gte(x => x.Created, DateTime.Now - timeSpan);
            var sort = Builders<SavedThread>.Sort.Descending(x => x.CommentCount);
            var findOptions = new FindOptions<SavedThread> { Sort = sort, Limit = limit, Projection = ThreadListProjection };
            var result =
                await _threads.FindAsync(gte, findOptions, cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }
        
        public async Task<List<SavedThread>> GetLastThreadsFilteredAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            string search,
            int limit = 100)
        {
            var result = await _threads.FindAsync(BuildThreadSearchFilter(search, DateTime.Now - timeSpan),
                ThreadSearchOptions(limit), cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }

        public async Task<List<SavedThread>> GetLastThreadsTodayAsync(CancellationToken cancellationToken, int limit)
        {
            var gte =
                Builders<SavedThread>.Filter.Gte(x => x.Created, DateTime.Today);
            var sort = Builders<SavedThread>.Sort.Descending(x => x.CommentCount);
            var findOptions = new FindOptions<SavedThread> { Sort = sort, Limit = limit, Projection = ThreadListProjection };
            var result =
                await _threads.FindAsync(gte, findOptions, cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }
        
        public async Task<List<SavedThread>> GetLastThreadsTodayFilteredAsync(CancellationToken cancellationToken, string search, int limit)
        {
            var result = await _threads.FindAsync(BuildThreadSearchFilter(search, DateTime.Today),
                ThreadSearchOptions(limit), cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }


        // No dedicated index: the existing { Created: -1 } index walks threads newest-first and the forum
        // filter is applied along the way, so the query stops after `limit` matches.
        public async Task<List<SavedThread>> GetLastThreadsOfForumAsync(string forumId, int limit, DateTime? before,
            CancellationToken cancellationToken = default)
        {
            var filter = Builders<SavedThread>.Filter.Eq(x => x.ForumId, forumId);
            if (before is { } cutoff)
            {
                filter &= Builders<SavedThread>.Filter.Lt(x => x.Created, cutoff);
            }

            var findOptions = new FindOptions<SavedThread>
            {
                Sort = Builders<SavedThread>.Sort.Descending(x => x.Created),
                Limit = limit,
                Projection = ThreadListProjection
            };
            using var result = await _threads.FindAsync(filter, findOptions, cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetCommentsForThreadAsync(string threadId, DateTime from,
            CancellationToken cancellationToken = default)
        {
            var filterId =
                Builders<Comment>.Filter.Eq(x => x.ThreadBody.ThreadId, threadId);
            var filterTime =
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, from);
            var filterUnion = Builders<Comment>.Filter.And(filterTime, filterId);
            var result = await _comments.FindAsync(filterUnion, cancellationToken: cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }

        public async Task<List<CommentChronologyRow>> GetChronologyRootsAsync(string threadId, DateTime from,
            ChronologyCursor after, int limit, CancellationToken cancellationToken = default)
        {
            var filter = Builders<Comment>.Filter.And(
                Builders<Comment>.Filter.Eq(x => x.ThreadBody.ThreadId, threadId),
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, from),
                Builders<Comment>.Filter.In(x => x.ParentCommentId, new string[] { null, "" }));

            if (after != null)
            {
                filter = Builders<Comment>.Filter.And(filter, Builders<Comment>.Filter.Or(
                    Builders<Comment>.Filter.Lt(x => x.CommentBody.Time, after.Time),
                    Builders<Comment>.Filter.And(
                        Builders<Comment>.Filter.Eq(x => x.CommentBody.Time, after.Time),
                        Builders<Comment>.Filter.Lt(x => x.CommentBody.DisqusId, after.DisqusId))));
            }

            var sort = Builders<Comment>.Sort
                .Descending(x => x.CommentBody.Time)
                .Descending(x => x.CommentBody.DisqusId);

            var graphLookup = new BsonDocument("$graphLookup", new BsonDocument
            {
                { "from", _comments.CollectionNamespace.CollectionName },
                { "startWith", "$comment.disqusId" },
                { "connectFromField", "comment.disqusId" },
                { "connectToField", "p" },
                { "as", "replies" },
                { "restrictSearchWithMatch", new BsonDocument("thread.threadId", threadId) }
            });

            var roots = await (await _comments.FindAsync(filter,
                new FindOptions<Comment> { Sort = sort, Limit = limit }, cancellationToken))
                .ToListAsync(cancellationToken);
            if (roots.Count == 0)
            {
                return new List<CommentChronologyRow>();
            }

            var rootIds = new BsonArray(roots.Select(x => (BsonValue)x.CommentBody.DisqusId));
            var pipeline = new BsonDocumentStagePipelineDefinition<Comment, CommentChronologyRow>(
                new[]
                {
                    new BsonDocument("$match", new BsonDocument
                    {
                        { "thread.threadId", threadId },
                        { "comment.disqusId", new BsonDocument("$in", rootIds) }
                    }),
                    graphLookup
                },
                MongoDB.Bson.Serialization.BsonSerializer.LookupSerializer<CommentChronologyRow>());

            var rows = await (await _comments.AggregateAsync(pipeline, cancellationToken: cancellationToken))
                .ToListAsync(cancellationToken);

            var rowsById = rows.GroupBy(x => x.CommentBody.DisqusId).ToDictionary(g => g.Key, g => g.First());
            return roots
                .Where(x => rowsById.ContainsKey(x.CommentBody.DisqusId))
                .Select(x => rowsById[x.CommentBody.DisqusId])
                .ToList();
        }

        public async Task<Dictionary<string, int>> GetParticipatedUsersAsync(string threadId, DateTime from,
            CancellationToken cancellationToken = default)
        {
            var filter = Builders<Comment>.Filter.And(
                Builders<Comment>.Filter.Eq(x => x.ThreadBody.ThreadId, threadId),
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, from));

            var groups = await _comments.Aggregate()
                .Match(filter)
                .Group(x => x.CommentBody.Author.UserId, g => new { UserId = g.Key, Count = g.Count() })
                .ToListAsync(cancellationToken);

            return groups
                .Where(g => g.UserId != null)
                .ToDictionary(g => g.UserId, g => g.Count);
        }

        public async Task<List<Comment>> GetLastCommentsForUserAsync(string userId,
            CancellationToken cancellationToken = default)
        {
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            // Without the hint the planner can walk { comment.time: -1 } across the whole collection to avoid the sort.
            var options = new FindOptions<Comment>
            {
                Sort = sort,
                Hint = new BsonDocument("comment.author.userId", 1),
                AllowDiskUse = true
            };
            return await (await _comments.FindAsync(x => x.CommentBody.Author.UserId == userId,
                options, cancellationToken)).ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetLastCommentsForUserAsync(CancellationToken cancellationToken, string userId,
            TimeSpan timeSpan)
        {
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            var filterForUserId = Builders<Comment>.Filter
                .Eq(x => x.CommentBody.Author.UserId, userId);
            var filterForTime = Builders<Comment>.Filter
                .Gte(x => x.CommentBody.Time, DateTime.Now - timeSpan);
            var filter = Builders<Comment>.Filter.And(filterForTime, filterForUserId);
            var options = new FindOptions<Comment>
            {
                Sort = sort,
                Hint = UserTimeDisqusIndexHint
            };
            var result = await _comments.FindAsync(filter, options, cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetUserCommentsInHourAsync(CancellationToken cancellationToken,
            string userId, DateTime hourStartUtc)
        {
            // Equality on the author plus a one-hour range is a bounded seek on the compound index, which also
            // returns newest-first, so the sort is free.
            var filter = Builders<Comment>.Filter.And(
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, hourStartUtc),
                Builders<Comment>.Filter.Lt(x => x.CommentBody.Time, hourStartUtc.AddHours(1)),
                Builders<Comment>.Filter.Eq(x => x.CommentBody.Author.UserId, userId));
            var options = new FindOptions<Comment>
            {
                Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time),
                Hint = UserTimeDisqusIndexHint
            };
            using var cursor = await _comments.FindAsync(filter, options, cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetUserCommentsInRangeAsync(CancellationToken cancellationToken,
            string userId, DateTime fromUtc, DateTime toUtc, int limit)
        {
            var options = new FindOptions<Comment>
            {
                Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time),
                Hint = UserTimeDisqusIndexHint,
                Limit = limit
            };
            using var cursor = await _comments.FindAsync(BuildUserRangeFilter(userId, fromUtc, toUtc), options,
                cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        public Task<long> CountUserCommentsInRangeAsync(CancellationToken cancellationToken, string userId,
            DateTime fromUtc, DateTime toUtc) =>
            _comments.CountDocumentsAsync(BuildUserRangeFilter(userId, fromUtc, toUtc),
                new CountOptions { Hint = UserTimeDisqusIndexHint }, cancellationToken);

        public async Task<IAsyncCursor<string>> GetUserCommentMessagesInRangeCursorAsync(
            CancellationToken cancellationToken, string userId, DateTime fromUtc, DateTime toUtc)
        {
            var options = new FindOptions<Comment, string>
            {
                BatchSize = 1000,
                Projection = Builders<Comment>.Projection.Expression(x => x.CommentBody.Message.Raw),
                Hint = UserTimeDisqusIndexHint,
                AllowDiskUse = true
            };
            return await _comments.FindAsync(BuildUserRangeFilter(userId, fromUtc, toUtc), options,
                cancellationToken);
        }

        // One bounded seek on the user+time index with no sort: the caller buckets by day itself, so ordering is
        // irrelevant and the whole year is read in a single pass with only time and text fetched.
        public async Task<IAsyncCursor<CommentTimeMessage>> GetUserCommentTimesAndMessagesInRangeCursorAsync(
            CancellationToken cancellationToken, string userId, DateTime fromUtc, DateTime toUtc)
        {
            var options = new FindOptions<Comment, CommentTimeMessage>
            {
                BatchSize = 2000,
                Projection = Builders<Comment>.Projection.Expression(x => new CommentTimeMessage
                {
                    Time = x.CommentBody.Time,
                    Raw = x.CommentBody.Message.Raw
                }),
                Hint = UserTimeDisqusIndexHint,
                AllowDiskUse = true
            };
            return await _comments.FindAsync(BuildUserRangeFilter(userId, fromUtc, toUtc), options,
                cancellationToken);
        }

        private static FilterDefinition<Comment> BuildUserRangeFilter(string userId, DateTime fromUtc,
            DateTime toUtc) =>
            Builders<Comment>.Filter.And(
                Builders<Comment>.Filter.Eq(x => x.CommentBody.Author.UserId, userId),
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, fromUtc),
                Builders<Comment>.Filter.Lt(x => x.CommentBody.Time, toUtc));

        public async Task<UserData> GetUserAsync(string userId, CancellationToken cancellationToken = default)
        {
            var query = Builders<UserData>.Filter.Eq(x => x.UserId, userId);
            return await _usersBase.Find(query).FirstOrDefaultAsync(cancellationToken);
        }


        public async Task<IEnumerable<UserForumAcivity>> BulkFetchUserForumActivitiesAsync(ISet<string> userIds,
            CancellationToken cancellationToken = default)
        {
            var query = Builders<UserForumAcivity>.Filter.In(x => x.UserId, userIds);
            return await _usersForumActivity.Find(query).ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> QueryAllCommentsAsync(CancellationToken cancellationToken, TimeSpan timeSpan)
        {
            var query = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now - timeSpan);
            var options = new FindOptions<Comment>();
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            options.Sort = sort;
                        var res = await _comments.FindAsync(query, options, cancellationToken);
            return await res.ToListAsync(cancellationToken);
        }


        public async Task<Comment> GetCommentAsync(string commentId, CancellationToken cancellationToken = default)
        {
            return await _comments.Find(x => x.CommentBody.DisqusId == commentId)
                .FirstOrDefaultAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetCommentsByIdsAsync(IReadOnlyCollection<string> commentIds,
            CancellationToken cancellationToken = default)
        {
            if (commentIds.Count == 0) return [];
            return await _comments.Find(Builders<Comment>.Filter.In(x => x.CommentBody.DisqusId, commentIds))
                .ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetRepliesToCommentsAsync(string threadId,
            IReadOnlyCollection<string> parentCommentIds, int limit, CancellationToken cancellationToken = default)
        {
            var filter = Builders<Comment>.Filter.And(
                Builders<Comment>.Filter.Eq(x => x.ThreadBody.ThreadId, threadId),
                Builders<Comment>.Filter.In(x => x.ParentCommentId, parentCommentIds));
            using var cursor = await _comments.FindAsync(filter, new FindOptions<Comment> { Limit = limit },
                cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetForumCommentsSinceAsync(string forumId, DateTime fromUtc, int limit,
            CancellationToken cancellationToken = default)
        {
            var filter = Builders<Comment>.Filter.And(
                Builders<Comment>.Filter.Eq(x => x.ForumId, forumId),
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, fromUtc));
            var options = new FindOptions<Comment>
            {
                // comment.time: -1 walks the newest comments first, and the time bound plus the limit stop the scan.
                Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time)
                    .Descending(x => x.CommentBody.DisqusId),
                Limit = limit,
                Hint = new BsonDocument("comment.time", -1)
            };
            using var cursor = await _comments.FindAsync(filter, options, cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetLastThreadCommentsAsync(string threadId, int limit,
            CancellationToken cancellationToken = default)
        {
            var options = new FindOptions<Comment>
            {
                Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time)
                    .Descending(x => x.CommentBody.DisqusId),
                Limit = limit
            };
            using var cursor = await _comments.FindAsync(
                Builders<Comment>.Filter.Eq(x => x.ThreadBody.ThreadId, threadId), options, cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetThreadCommentsInRangeAsync(string threadId, DateTime fromUtc,
            DateTime toUtc, int limit, CancellationToken cancellationToken = default)
        {
            var filter = Builders<Comment>.Filter.And(
                Builders<Comment>.Filter.Eq(x => x.ThreadBody.ThreadId, threadId),
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, fromUtc),
                Builders<Comment>.Filter.Lte(x => x.CommentBody.Time, toUtc));
            var options = new FindOptions<Comment>
            {
                Sort = Builders<Comment>.Sort.Ascending(x => x.CommentBody.Time)
                    .Ascending(x => x.CommentBody.DisqusId),
                Limit = limit
            };
            using var cursor = await _comments.FindAsync(filter, options, cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        public async Task AppendVoteAsync(DisqusVote vote)
        {
            // Timed vote state, unique per (comment, voter) via the composite _id: a cast (±1) upserts the
            // user's current vote with its ingestion time, a retraction (anything else, matching the embedded
            // logic below) deletes it. The embedded votes.up/down stays the source of truth for vote counts.
            var voteKey = Builders<TimestampedVote>.Filter.Eq(v => v.Id,
                new TimestampedVoteKey { CommentId = vote.CommentId, VoterUserId = vote.VoterUserId });
            if (vote.Vote is 1 or -1)
            {
                await _votesWithTime.ReplaceOneAsync(voteKey, new TimestampedVote
                {
                    Id = new TimestampedVoteKey { CommentId = vote.CommentId, VoterUserId = vote.VoterUserId },
                    ForumId = vote.ForumId,
                    ThreadId = vote.ThreadId,
                    Vote = vote.Vote,
                    RecipientUserId = vote.RecipientUserId,
                    Time = DateTime.UtcNow
                }, new ReplaceOptions { IsUpsert = true });
            }
            else
            {
                await _votesWithTime.DeleteOneAsync(voteKey);
            }

            var commentQuery = await _comments
                .FindAsync(c => c.CommentBody.DisqusId == vote.CommentId);
            var comment = await commentQuery.FirstOrDefaultAsync();
            if (comment != null)
            {
                var commentFilter = Builders<Comment>.Filter.Eq(c => c.CommentBody.DisqusId, vote.CommentId);
                var updateVote = Builders<Comment>.Update
                    .Pull(c => c.VotesData.Upvotes, vote.VoterUserId)
                    .Pull(c => c.VotesData.Downvotes, vote.VoterUserId);
                if (vote.Vote == 1)
                {
                    updateVote = Builders<Comment>.Update
                        .Pull(c => c.VotesData.Downvotes, vote.VoterUserId)
                        .AddToSet(c => c.VotesData.Upvotes, vote.VoterUserId);
                }
                else if (vote.Vote == -1)
                {
                    updateVote = Builders<Comment>.Update
                        .Pull(c => c.VotesData.Upvotes, vote.VoterUserId)
                        .AddToSet(c => c.VotesData.Downvotes, vote.VoterUserId);
                }

                await _comments.UpdateOneAsync(commentFilter, updateVote);
                await _regorings.UpdateOneAsync(commentFilter, updateVote);
            }
        }

        public async Task<List<Comment>> GetMostUpvotedCommentsAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan, int limit = 100)
        {
            var aggregationPipeline = new[]
            {
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            { "comment.time", new BsonDocument { { "$gte", DateTime.Now - timeSpan } } }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$addFields", new BsonDocument
                        {
                            { "upvoteCnt", new BsonDocument { { "$size", "$votes.up" } } },
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$sort", new BsonDocument("upvoteCnt", -1)
                    }
                },
                new BsonDocument
                {
                    {
                        "$limit", limit
                    }
                }
            };
            var query = await _comments.AggregateAsync<Comment>(aggregationPipeline,
                cancellationToken: cancellationToken);
            return await query.ToListAsync(cancellationToken);
        }

        public async Task<List<TrollInformation>> GetTopTrollsAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan)
        {
            var pipe = new[]
            {
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            { "comment.time", new BsonDocument { { "$gte", DateTime.Now - timeSpan } } }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$group", new BsonDocument
                        {
                            { "_id", "$comment.author.userId" },
                            {
                                "upvotes",
                                new BsonDocument { { "$sum", new BsonDocument { { "$size", "$votes.up" } } } }
                            },
                            {
                                "downvotes",
                                new BsonDocument { { "$sum", new BsonDocument { { "$size", "$votes.down" } } } }
                            }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            { "upvotes", new BsonDocument { { "$gt", 0 } } }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            { "downvotes", new BsonDocument { { "$gt", 0 } } }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$addFields", new BsonDocument
                        {
                            { "allVotes", new BsonDocument { { "$add", new BsonArray { "$upvotes", "$downvotes" } } } },
                            {
                                "voteRatio",
                                new BsonDocument { { "$divide", new BsonArray { "$upvotes", "$downvotes" } } }
                            }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            { "allVotes", new BsonDocument { { "$gt", 25 } } }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            { "voteRatio", new BsonDocument { { "$lt", 1 } } }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$sort", new BsonDocument("voteRatio", 1)
                    }
                },
            };

            var aggregation =
                await _comments.AggregateAsync<TrollInformation>(pipe, cancellationToken: cancellationToken);
            return await aggregation.ToListAsync(cancellationToken);
        }

        // The comment.time index bounds the scan to the comments posted in the window and serves the newest-first
        // sort, so the cursor streams without an in-memory sort. votes.up / votes.down are not indexed, so the voter
        // condition is checked on each comment of the window; the projection keeps only the few fields the reduce needs.
        public Task<IAsyncCursor<CastVote>> GetVotesCastByUserCursorAsync(string userId, DateTime fromUtc,
            DateTime toUtc, bool? upvotes, CancellationToken cancellationToken = default)
        {
            var voter = new BsonArray();
            if (upvotes != false) voter.Add(new BsonDocument("votes.up", userId));
            if (upvotes != true) voter.Add(new BsonDocument("votes.down", userId));

            var pipeline = new[]
            {
                new BsonDocument("$match", new BsonDocument
                {
                    { "comment.time", new BsonDocument { { "$gte", fromUtc }, { "$lt", toUtc } } },
                    { "$or", voter }
                }),
                new BsonDocument("$sort", new BsonDocument("comment.time", -1)),
                new BsonDocument("$project", new BsonDocument
                {
                    { "_id", 0 },
                    { "id", "$comment.disqusId" },
                    { "t", "$comment.time" },
                    { "f", "$forum" },
                    { "th", "$thread.threadId" },
                    { "tn", "$thread.name" },
                    { "tl", "$thread.link" },
                    { "a", "$comment.author.userId" },
                    { "an", "$comment.author.displayName" },
                    {
                        "up", new BsonDocument("$in", new BsonArray
                        {
                            userId, new BsonDocument("$ifNull", new BsonArray { "$votes.up", new BsonArray() })
                        })
                    }
                })
            };

            return _comments.AggregateAsync<CastVote>(pipeline, new AggregateOptions
            {
                BatchSize = 1000,
                AllowDiskUse = true,
                Hint = new BsonDocument("comment.time", -1)
            }, cancellationToken);
        }

        // The per-user index { comment.author.userId, comment.time } seeks straight to the user's comments of the window
        // in newest-first order, so the cursor streams without an in-memory sort. Only comments with at least one vote
        // of the requested direction match; the projection keeps the voter IDs and the few fields the reduce needs.
        public Task<IAsyncCursor<ReceivedVoteComment>> GetVotesReceivedByUserCursorAsync(string userId,
            DateTime fromUtc, DateTime toUtc, bool? upvotes, CancellationToken cancellationToken = default)
        {
            var voted = new BsonArray();
            if (upvotes != false) voted.Add(new BsonDocument("votes.up.0", new BsonDocument("$exists", true)));
            if (upvotes != true) voted.Add(new BsonDocument("votes.down.0", new BsonDocument("$exists", true)));

            BsonValue Voters(string field, bool included) => included
                ? new BsonDocument("$ifNull", new BsonArray { "$votes." + field, new BsonArray() })
                : new BsonDocument("$literal", new BsonArray());

            var pipeline = new[]
            {
                new BsonDocument("$match", new BsonDocument
                {
                    { "comment.author.userId", userId },
                    { "comment.time", new BsonDocument { { "$gte", fromUtc }, { "$lt", toUtc } } },
                    { "$or", voted }
                }),
                new BsonDocument("$sort", new BsonDocument("comment.time", -1)),
                new BsonDocument("$project", new BsonDocument
                {
                    { "_id", 0 },
                    { "id", "$comment.disqusId" },
                    { "t", "$comment.time" },
                    { "f", "$forum" },
                    { "th", "$thread.threadId" },
                    { "tn", "$thread.name" },
                    { "tl", "$thread.link" },
                    { "up", Voters("up", upvotes != false) },
                    { "down", Voters("down", upvotes != true) }
                })
            };

            return _comments.AggregateAsync<ReceivedVoteComment>(pipeline, new AggregateOptions
            {
                BatchSize = 1000,
                AllowDiskUse = true,
                Hint = UserTimeDisqusIndexHint
            }, cancellationToken);
        }

        public async Task<UserVoteSummary> GetUserVoteSummaryAsync(CancellationToken cancellationToken, string userId,
            TimeSpan timeSpan)
        {
            var cutoff = DateTime.Now - timeSpan;

            // Received and given have different best access paths, so they are two aggregations run in parallel:
            //
            //   received — comments THIS user authored. The comment.author.userId index makes this a seek
            //              straight to the user's comments; we then unwind their up/down voters.
            //   given    — comments this user VOTED on. votes.up/down are not indexed, so this is bounded only
            //              by the comment.time range index (a window scan) and filtered on vote membership.
            //              Votes carry no timestamp, so the window applies to the comment's post time.
            //
            // Running both at once keeps wall-clock at the (unavoidable) given scan rather than received + given.
            var receivedPipeline = new[]
            {
                new BsonDocument("$match", new BsonDocument
                {
                    { "comment.author.userId", userId },
                    { "comment.time", new BsonDocument("$gte", cutoff) }
                }),
                new BsonDocument("$project", new BsonDocument
                {
                    { "up", new BsonDocument("$ifNull", new BsonArray { "$votes.up", new BsonArray() }) },
                    { "down", new BsonDocument("$ifNull", new BsonArray { "$votes.down", new BsonArray() }) }
                }),
                new BsonDocument("$facet", new BsonDocument
                {
                    {
                        "up", new BsonArray
                        {
                            new BsonDocument("$unwind", "$up"),
                            new BsonDocument("$group", new BsonDocument { { "_id", "$up" }, { "c", new BsonDocument("$sum", 1) } })
                        }
                    },
                    {
                        "down", new BsonArray
                        {
                            new BsonDocument("$unwind", "$down"),
                            new BsonDocument("$group", new BsonDocument { { "_id", "$down" }, { "c", new BsonDocument("$sum", 1) } })
                        }
                    }
                })
            };

            var givenPipeline = new[]
            {
                new BsonDocument("$match", new BsonDocument
                {
                    { "comment.time", new BsonDocument("$gte", cutoff) },
                    {
                        "$or", new BsonArray
                        {
                            new BsonDocument("votes.up", userId),
                            new BsonDocument("votes.down", userId)
                        }
                    }
                }),
                new BsonDocument("$group", new BsonDocument
                {
                    { "_id", "$comment.author.userId" },
                    { "up", new BsonDocument("$sum", new BsonDocument("$cond", new BsonArray
                    {
                        new BsonDocument("$in", new BsonArray { userId, new BsonDocument("$ifNull", new BsonArray { "$votes.up", new BsonArray() }) }), 1, 0
                    })) },
                    { "down", new BsonDocument("$sum", new BsonDocument("$cond", new BsonArray
                    {
                        new BsonDocument("$in", new BsonArray { userId, new BsonDocument("$ifNull", new BsonArray { "$votes.down", new BsonArray() }) }), 1, 0
                    })) }
                })
            };

            var options = new AggregateOptions { AllowDiskUse = true };

            async Task<BsonDocument> RunReceivedAsync() =>
                await (await _comments.AggregateAsync<BsonDocument>(receivedPipeline, options, cancellationToken))
                    .FirstOrDefaultAsync(cancellationToken);

            async Task<List<BsonDocument>> RunGivenAsync() =>
                await (await _comments.AggregateAsync<BsonDocument>(givenPipeline, options, cancellationToken))
                    .ToListAsync(cancellationToken);

            var receivedTask = RunReceivedAsync();
            var givenTask = RunGivenAsync();
            await Task.WhenAll(receivedTask, givenTask);
            var receivedFacet = receivedTask.Result;
            var givenGroups = givenTask.Result;

            var receivedUpByUser = BucketsToMap(receivedFacet, "up");
            var receivedDownByUser = BucketsToMap(receivedFacet, "down");

            var givenUpByUser = new Dictionary<string, int>();
            var givenDownByUser = new Dictionary<string, int>();
            foreach (var group in givenGroups)
            {
                if (group["_id"].IsBsonNull)
                {
                    continue;
                }

                var authorId = group["_id"].AsString;
                var up = group.GetValue("up", 0).ToInt32();
                var down = group.GetValue("down", 0).ToInt32();
                if (up > 0)
                {
                    givenUpByUser[authorId] = up;
                }

                if (down > 0)
                {
                    givenDownByUser[authorId] = down;
                }
            }

            return new UserVoteSummary
            {
                UserId = userId,
                DaysBack = (int) timeSpan.TotalDays,
                ReceivedUpvotes = receivedUpByUser.Values.Sum(),
                ReceivedDownvotes = receivedDownByUser.Values.Sum(),
                GivenUpvotes = givenUpByUser.Values.Sum(),
                GivenDownvotes = givenDownByUser.Values.Sum(),
                ReceivedUpvotesByUser = receivedUpByUser,
                ReceivedDownvotesByUser = receivedDownByUser,
                GivenUpvotesByUser = givenUpByUser,
                GivenDownvotesByUser = givenDownByUser
            };
        }

        // Turns a facet field holding an array of { _id: userId, c: count } buckets into a userId → count map.
        private static Dictionary<string, int> BucketsToMap(BsonDocument facet, string field)
        {
            var map = new Dictionary<string, int>();
            if (facet == null)
            {
                return map;
            }

            foreach (var bucket in facet.GetValue(field, new BsonArray()).AsBsonArray)
            {
                var id = bucket["_id"];
                if (!id.IsBsonNull)
                {
                    map[id.AsString] = bucket.AsBsonDocument.GetValue("c", 0).ToInt32();
                }
            }

            return map;
        }

        public async Task<ForumEngagementRelations> GetForumEngagementRelationsAsync(
            CancellationToken cancellationToken, string forumId, TimeSpan timeSpan)
        {
            var cutoff = DateTime.Now - timeSpan;

            // Votes: one comment.time range scan (the only index we can rely on) narrowed to this forum, then a
            // $facet that unwinds the up/down vote arrays and groups by (voter, author) so every directed vote
            // relation in the forum is counted in a single pass.
            var votePipeline = new[]
            {
                new BsonDocument("$match", new BsonDocument
                {
                    { "forum", forumId },
                    { "comment.time", new BsonDocument("$gte", cutoff) }
                }),
                new BsonDocument("$project", new BsonDocument
                {
                    { "author", "$comment.author.userId" },
                    { "time", "$comment.time" },
                    { "up", new BsonDocument("$ifNull", new BsonArray { "$votes.up", new BsonArray() }) },
                    { "down", new BsonDocument("$ifNull", new BsonArray { "$votes.down", new BsonArray() }) }
                }),
                new BsonDocument("$facet", new BsonDocument
                {
                    {
                        "up", new BsonArray
                        {
                            new BsonDocument("$unwind", "$up"),
                            new BsonDocument("$group", new BsonDocument
                            {
                                { "_id", new BsonDocument { { "v", "$up" }, { "a", "$author" } } },
                                { "c", new BsonDocument("$sum", 1) }
                            })
                        }
                    },
                    {
                        "down", new BsonArray
                        {
                            new BsonDocument("$unwind", "$down"),
                            new BsonDocument("$group", new BsonDocument
                            {
                                { "_id", new BsonDocument { { "v", "$down" }, { "a", "$author" } } },
                                { "c", new BsonDocument("$sum", 1) }
                            })
                        }
                    },
                    {
                        "activity", new BsonArray
                        {
                            new BsonDocument("$group", new BsonDocument
                            {
                                {
                                    // The start of the hour of the post time.
                                    "_id", new BsonDocument("$subtract", new BsonArray
                                    {
                                        "$time",
                                        new BsonDocument("$mod", new BsonArray
                                        {
                                            new BsonDocument("$toLong", "$time"),
                                            3_600_000L
                                        })
                                    })
                                },
                                { "c", new BsonDocument("$sum", 1) },
                                { "up", new BsonDocument("$sum", new BsonDocument("$size", "$up")) },
                                { "down", new BsonDocument("$sum", new BsonDocument("$size", "$down")) }
                            }),
                            new BsonDocument("$sort", new BsonDocument("_id", 1))
                        }
                    },
                    {
                        "authors", new BsonArray
                        {
                            new BsonDocument("$group", new BsonDocument
                            {
                                { "_id", "$author" },
                                { "c", new BsonDocument("$sum", 1) }
                            })
                        }
                    }
                })
            };

            // Replies: match replies posted in this forum within the window (p = parent commentId, non-null),
            // resolve the parent's author by its disqusId via $lookup (comment.disqusId is indexed — see
            // GetCommentsForAnAnsweringUsersAsync), then group by (replier, parent author). $unwind drops replies
            // whose parent is no longer in the collection.
            var replyPipeline = new[]
            {
                new BsonDocument("$match", new BsonDocument
                {
                    { "forum", forumId },
                    { "comment.time", new BsonDocument("$gte", cutoff) },
                    { "p", new BsonDocument("$ne", BsonNull.Value) }
                }),
                new BsonDocument("$lookup", new BsonDocument
                {
                    { "from", "comments-all" },
                    { "localField", "p" },
                    { "foreignField", "comment.disqusId" },
                    { "as", "parent" }
                }),
                new BsonDocument("$unwind", "$parent"),
                new BsonDocument("$group", new BsonDocument
                {
                    {
                        "_id", new BsonDocument
                        {
                            { "v", "$comment.author.userId" },
                            { "a", "$parent.comment.author.userId" }
                        }
                    },
                    { "c", new BsonDocument("$sum", 1) }
                })
            };

            var voteFacet = await (await _comments.AggregateAsync<BsonDocument>(votePipeline,
                new AggregateOptions { AllowDiskUse = true }, cancellationToken)).FirstOrDefaultAsync(cancellationToken);
            var replyGroups = await (await _comments.AggregateAsync<BsonDocument>(replyPipeline,
                new AggregateOptions { AllowDiskUse = true }, cancellationToken)).ToListAsync(cancellationToken);

            var upvotesByVoter = BuildPairMap(FacetField(voteFacet, "up"));
            var downvotesByVoter = BuildPairMap(FacetField(voteFacet, "down"));
            var repliesByReplier = BuildPairMap(new BsonArray(replyGroups));

            return new ForumEngagementRelations
            {
                ForumId = forumId,
                DaysBack = (int) timeSpan.TotalDays,
                TotalUpvotes = upvotesByVoter.Values.Sum(inner => inner.Values.Sum()),
                TotalDownvotes = downvotesByVoter.Values.Sum(inner => inner.Values.Sum()),
                TotalReplies = repliesByReplier.Values.Sum(inner => inner.Values.Sum()),
                UpvotesByVoter = upvotesByVoter,
                DownvotesByVoter = downvotesByVoter,
                RepliesByReplier = repliesByReplier,
                Activity = FacetField(voteFacet, "activity")
                    .Select(bucket => new EngagementBucket
                    {
                        Bucket = bucket["_id"].ToUniversalTime(),
                        Comments = bucket["c"].ToInt32(),
                        Upvotes = bucket["up"].ToInt32(),
                        Downvotes = bucket["down"].ToInt32()
                    })
                    .ToList(),
                CommentsByUser = FacetField(voteFacet, "authors")
                    .Where(author => author["_id"].IsString)
                    .ToDictionary(author => author["_id"].AsString, author => author["c"].ToInt32())
            };
        }

        public async Task<VoteTimeline> GetVoteTimelineAsync(CancellationToken cancellationToken, string forumId,
            TimeSpan timeSpan)
        {
            // votesWithTime.Time is captured as UTC on ingestion, and comment.time is deserialized as UTC,
            // so both are filtered against the same UTC cutoff.
            var to = DateTime.UtcNow;
            var from = to - timeSpan;
            var hasForum = !string.IsNullOrWhiteSpace(forumId);

            var voteFilter = Builders<TimestampedVote>.Filter.Gte(v => v.Time, from);
            if (hasForum)
            {
                voteFilter = Builders<TimestampedVote>.Filter.And(voteFilter,
                    Builders<TimestampedVote>.Filter.Eq(v => v.ForumId, forumId));
            }

            var voteDocs = await (await _votesWithTime.FindAsync(voteFilter, cancellationToken: cancellationToken))
                .ToListAsync(cancellationToken);

            var commentFilter = Builders<Comment>.Filter.Gte(c => c.CommentBody.Time, from);
            if (hasForum)
            {
                commentFilter = Builders<Comment>.Filter.And(commentFilter,
                    Builders<Comment>.Filter.Eq(c => c.ForumId, forumId));
            }

            var commentDocs = await (await _comments.FindAsync(commentFilter,
                    new FindOptions<Comment> { Projection = Builders<Comment>.Projection.Exclude(c => c.Images) },
                    cancellationToken))
                .ToListAsync(cancellationToken);

            var events = new List<VoteTimelineEvent>(voteDocs.Count + commentDocs.Count);
            events.AddRange(voteDocs.Select(v => new VoteTimelineEvent
            {
                Type = "vote",
                Time = v.Time,
                ForumId = v.ForumId,
                ThreadId = v.ThreadId,
                CommentId = v.Id.CommentId,
                VoterUserId = v.Id.VoterUserId,
                RecipientUserId = v.RecipientUserId,
                Vote = v.Vote
            }));

            // A reply is a comment with a parent (p). Resolve the parent's author (the reply's recipient)
            // from the comments already in the window — best-effort, null when the parent predates the window.
            // No extra query: this reuses the comments we fetched.
            var authorByCommentId = commentDocs
                .Where(c => c.CommentBody?.DisqusId != null)
                .GroupBy(c => c.CommentBody.DisqusId)
                .ToDictionary(g => g.Key, g => g.First().CommentBody.Author?.UserId);

            var comments = 0;
            var replies = 0;
            foreach (var c in commentDocs)
            {
                var isReply = !string.IsNullOrEmpty(c.ParentCommentId);
                if (isReply) replies++; else comments++;
                events.Add(new VoteTimelineEvent
                {
                    Type = isReply ? "reply" : "comment",
                    Time = c.CommentBody.Time,
                    ForumId = c.ForumId,
                    ThreadId = c.ThreadBody?.ThreadId,
                    CommentId = c.CommentBody.DisqusId,
                    AuthorUserId = c.CommentBody.Author?.UserId,
                    AuthorDisplayName = c.CommentBody.Author?.DisplayName,
                    ParentCommentId = isReply ? c.ParentCommentId : null,
                    RecipientUserId = isReply && authorByCommentId.TryGetValue(c.ParentCommentId, out var parentAuthor)
                        ? parentAuthor
                        : null
                });
            }
            events.Sort((a, b) => a.Time.CompareTo(b.Time));

            return new VoteTimeline
            {
                ForumId = forumId,
                From = from,
                To = to,
                TotalVotes = voteDocs.Count,
                TotalComments = comments,
                TotalReplies = replies,
                Events = events
            };
        }

        private static BsonArray FacetField(BsonDocument facet, string field) =>
            facet?.GetValue(field, new BsonArray()).AsBsonArray ?? new BsonArray();

        // Turns an array of { _id: { v: source, a: target }, c: count } buckets into a nested
        // source → (target → count) map, skipping buckets with a missing source or target.
        private static Dictionary<string, Dictionary<string, int>> BuildPairMap(BsonArray buckets)
        {
            var map = new Dictionary<string, Dictionary<string, int>>();
            foreach (var bucket in buckets)
            {
                var doc = bucket.AsBsonDocument;
                var id = doc["_id"].AsBsonDocument;
                var source = id.GetValue("v", BsonNull.Value);
                var target = id.GetValue("a", BsonNull.Value);
                if (source.IsBsonNull || target.IsBsonNull)
                {
                    continue;
                }

                if (!map.TryGetValue(source.AsString, out var inner))
                {
                    inner = new Dictionary<string, int>();
                    map[source.AsString] = inner;
                }

                inner[target.AsString] = doc.GetValue("c", 0).ToInt32();
            }

            return map;
        }

        public async Task<List<DisqusCredential>> GetAllRobotsAsync(CancellationToken cancellationToken)
        {
            var findAsync = await _robots.FindAsync(x => true, cancellationToken: cancellationToken);
            return await findAsync.ToListAsync(cancellationToken);
        }

        public async Task<List<QuestionAndAnswer>> GetCommentsForAnAnsweringUsersAsync(
            CancellationToken cancellationToken, string answerUserId, int limit = 1000)
        {
            var filter = Builders<Comment>.Filter.And(
                Builders<Comment>.Filter.Eq(x => x.CommentBody.Author.UserId, answerUserId),
                Builders<Comment>.Filter.Ne(x => x.ParentCommentId, null));
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            var answersCursor = await
                _comments.FindAsync(filter, new FindOptions<Comment> { Sort = sort, Limit = limit },
                    cancellationToken);
            var answers = await answersCursor.ToListAsync(cancellationToken);
            var parentIds = answers
                .Where(answer => answer.ParentCommentId != null)
                .Select(answer => answer.ParentCommentId)
                .Distinct()
                .ToList();
            var questions = parentIds.Count == 0
                ? new List<Comment>()
                : await _comments.Find(
                        Builders<Comment>.Filter.In(x => x.CommentBody.DisqusId, parentIds))
                    .ToListAsync(cancellationToken);
            var questionsById = questions.ToDictionary(question => question.CommentBody.DisqusId);
            var questionsAndAnswers = new List<QuestionAndAnswer>();
            foreach (var answer in answers)
            {
                if (answer.ParentCommentId != null && questionsById.TryGetValue(answer.ParentCommentId,
                        out var question))
                {
                    questionsAndAnswers.Add(new QuestionAndAnswer(question, answer));
                }
            }

            return questionsAndAnswers;
        }

        public async Task<List<ContainerServiceMetrics>> GetContainerMetricsAsync(DateTime from, DateTime to,
            int resolutionSeconds, string serviceName, CancellationToken cancellationToken = default)
        {
            var bucketMs = resolutionSeconds * 1000L;
            var filter = new BsonDocument("collectedAt", new BsonDocument { { "$gte", from }, { "$lte", to } });
            if (!string.IsNullOrEmpty(serviceName))
            {
                filter["serviceName"] = serviceName;
            }

            // Everything runs inside mongod so only one small document per bucket crosses the wire. $match is
            // served by the collectedAt / (serviceName, collectedAt) indexes, which also provide the $sort order.
            // Counters are cumulative, so the last sample of a bucket is kept; gauges are averaged.
            var ms = new BsonDocument("$toLong", "$collectedAt");
            var pipeline = new[]
            {
                new BsonDocument("$match", filter),
                new BsonDocument("$sort", new BsonDocument("collectedAt", 1)),
                new BsonDocument("$group", new BsonDocument
                {
                    { "_id", new BsonDocument
                        {
                            { "s", "$serviceName" }, { "r", "$replicaIndex" },
                            { "b", new BsonDocument("$subtract", new BsonArray
                                { ms, new BsonDocument("$mod", new BsonArray { ms, bucketMs }) }) }
                        } },
                    { "name", new BsonDocument("$last", "$containerName") },
                    { "cpu", new BsonDocument("$avg", "$cpuPercent") },
                    { "mem", new BsonDocument("$avg", "$memUsageBytes") },
                    { "memLimit", new BsonDocument("$last", "$memLimitBytes") },
                    { "memPct", new BsonDocument("$avg", "$memPercent") },
                    { "rx", new BsonDocument("$last", "$netRxBytes") },
                    { "tx", new BsonDocument("$last", "$netTxBytes") },
                    { "br", new BsonDocument("$last", "$blkReadBytes") },
                    { "bw", new BsonDocument("$last", "$blkWriteBytes") }
                }),
                new BsonDocument("$sort", new BsonDocument { { "_id.s", 1 }, { "_id.r", 1 }, { "_id.b", 1 } }),
                new BsonDocument("$group", new BsonDocument
                {
                    { "_id", new BsonDocument { { "s", "$_id.s" }, { "r", "$_id.r" } } },
                    { "name", new BsonDocument("$last", "$name") },
                    { "points", new BsonDocument("$push", new BsonDocument
                        {
                            { "b", "$_id.b" }, { "cpu", "$cpu" }, { "mem", "$mem" }, { "memLimit", "$memLimit" },
                            { "memPct", "$memPct" }, { "rx", "$rx" }, { "tx", "$tx" }, { "br", "$br" }, { "bw", "$bw" }
                        }) }
                }),
                new BsonDocument("$sort", new BsonDocument { { "_id.s", 1 }, { "_id.r", 1 } })
            };

            var docs = await _containerMetrics
                .Aggregate<BsonDocument>(pipeline, new AggregateOptions { AllowDiskUse = true },
                    cancellationToken)
                .ToListAsync(cancellationToken);

            return docs
                .GroupBy(d => d["_id"]["s"].AsString)
                .Select(g => new ContainerServiceMetrics(g.Key, g.Select(d => new ContainerReplicaSeries(
                    d["_id"]["r"].ToInt32(),
                    d["name"].IsBsonNull ? "" : d["name"].AsString,
                    d["points"].AsBsonArray.Select(p => new ContainerMetricPoint(
                        DateTime.UnixEpoch.AddMilliseconds(p["b"].ToInt64()),
                        p["cpu"].ToDouble(), p["mem"].ToInt64(), p["memLimit"].ToInt64(), p["memPct"].ToDouble(),
                        p["rx"].ToInt64(), p["tx"].ToInt64(), p["br"].ToInt64(), p["bw"].ToInt64())).ToList()))
                    .ToList()))
                .ToList();
        }
    }
}
