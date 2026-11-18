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
        private readonly IMongoCollection<BsonDocument> _threadsRaw;
        private volatile bool _threadSearchKeysReady;
        private readonly IMongoCollection<DisqusCredential> _robots;
        private readonly IMongoCollection<TimestampedVote> _votesWithTime;
        private readonly IMongoCollection<UserBackfillRun> _userBackfillRuns;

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
            MongoClientSettings mongoClientSettings = new MongoClientSettings
            {
                Server = new MongoServerAddress(mongoHost, mongoPort),
                ConnectTimeout = TimeSpan.FromSeconds(15),
                WaitQueueTimeout = TimeSpan.FromSeconds(10),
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
            _threadsRaw = database.GetCollection<BsonDocument>("threads");
            _robots = database.GetCollection<DisqusCredential>("robots");
            _votesWithTime = database.GetCollection<TimestampedVote>("votesWithTime");
            _userBackfillRuns = database.GetCollection<UserBackfillRun>("user_backfill_runs");

            // Uniqueness per (comment, voter) is enforced by the composite _id, so the only secondary index
            // is for the timeline query: "forum == X (optional) AND ts >= cutoff". A compound { f: 1, ts: 1 }
            // — equality prefix, then the time range — serves the forum-scoped slider (the primary pattern)
            // optimally. The rarer all-forums query (no forum predicate) can't use it as a bounded prefix and
            // falls back to a scan; results are time-sorted in memory either way. CreateOne is idempotent.
            _votesWithTime.Indexes.CreateOne(new CreateIndexModel<TimestampedVote>(
                Builders<TimestampedVote>.IndexKeys
                    .Ascending(v => v.ForumId)
                    .Ascending(v => v.Time)));

            // Thread search sorts by Created descending. This index lets MongoDB walk threads newest-first and
            // stop once `limit` matches are found, instead of sorting every match in memory. The regex filter
            // itself is unanchored and case-insensitive, so it can't use the index for bounds.
            _threads.Indexes.CreateOne(new CreateIndexModel<SavedThread>(
                Builders<SavedThread>.IndexKeys.Descending(x => x.Created)));

            // Multikey index over trigram keys; used as a prefilter once the backfill has completed.
            _threads.Indexes.CreateOne(new CreateIndexModel<SavedThread>(
                Builders<SavedThread>.IndexKeys.Ascending(x => x.SearchKeys)));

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

        public async Task<IAsyncCursor<Comment>> SearchCommentsCursored(
            CancellationToken cancellationToken,
            CommentSearchTextContains contains,
            ISet<string> userIds,
            ISet<string> forumIds,
            List<string> texts,
            int limit = 100,
            int offset = 0,
            int batchSize = 1)
        {
            var userSearchFilter = Builders<Comment>.Filter.In(x => x.CommentBody.Author.UserId, userIds);
            var textSearchFilters = texts.Select(text =>
                Builders<Comment>.Filter.Regex(y => y.CommentBody.Message.Raw, $"/{text}/is"));
            var textFilter = contains == CommentSearchTextContains.AND
                ? Builders<Comment>.Filter.And(textSearchFilters)
                : Builders<Comment>.Filter.Or(textSearchFilters);
            FilterDefinition<Comment> filter;
            if (!texts.Any() && userIds.Any())
            {
                filter = userSearchFilter;
            }
            else if (texts.Any() && !userIds.Any())
            {
                filter = textFilter;
            }
            else if (texts.Any() && userIds.Any())
            {
                filter = Builders<Comment>.Filter.And(userSearchFilter, textFilter);
            }
            else
            {
                throw new Exception("Invalid filter");
            }

            if (forumIds.Any())
            {
                var forumFilter = Builders<Comment>.Filter.In(x => x.ForumId, forumIds);
                filter = Builders<Comment>.Filter.And(forumFilter, filter);
            }

            var findOptions = new FindOptions<Comment>();
            if (limit != 0) findOptions.Limit = limit;
            if (offset != 0) findOptions.Skip = offset;
            if (batchSize != 0) findOptions.BatchSize = batchSize;
            findOptions.Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            // The unanchored case-insensitive regex can't use an index, so pin the index that bounds the work:
            // with users, read only their comments via { comment.author.userId: 1 } and sort the (small) match
            // set; without users, walk { comment.time: -1 } newest-first and stop as soon as `limit` matches
            // are found, with no blocking sort.
            if (userIds.Any())
            {
                findOptions.Hint = new BsonDocument("comment.author.userId", 1);
                findOptions.AllowDiskUse = true;
            }
            else
            {
                findOptions.Hint = new BsonDocument("comment.time", -1);
            }

            return await _comments.FindAsync(filter, findOptions, cancellationToken);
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

        public async Task<List<string>> GetCommentMessagesForUserAsync(CancellationToken cancellationToken,
            string userId, TimeSpan window)
        {
            var fb = Builders<Comment>.Filter;
            // comment.time is UTC. The userId hint reads only this user's comments instead of every comment in the
            // window across all users. Word counts do not depend on order, so there is no sort.
            var filter = fb.And(
                fb.Eq(x => x.CommentBody.Author.UserId, userId),
                fb.Gte(x => x.CommentBody.Time, DateTime.UtcNow - window));
            var options = new FindOptions<Comment, string>
            {
                Projection = Builders<Comment>.Projection.Expression(x => x.CommentBody.Message.Raw),
                Hint = new BsonDocument("comment.author.userId", 1)
            };
            using var cursor = await _comments.FindAsync(filter, options, cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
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
            if (before != null)
            {
                filter = fb.And(filter, fb.Or(
                    fb.Lt(x => x.CommentBody.Time, before.Time),
                    fb.And(fb.Eq(x => x.CommentBody.Time, before.Time),
                        fb.Lt(x => x.CommentBody.DisqusId, before.DisqusId))));
            }

            var options = new FindOptions<Comment, TProjection>
            {
                BatchSize = batchSize,
                Projection = projection,
                Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time)
                    .Descending(x => x.CommentBody.DisqusId),
                Hint = new BsonDocument("comment.time", -1),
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

        public async Task ActivateWatchedForumAsync(string disqusId)
        {
            var filter = Builders<WatchedForum>.Filter.Eq(x => x.DisqusID, disqusId);
            var update = Builders<WatchedForum>.Update.Set(x => x.Deactivated, false);
            await _watchedForums.FindOneAndUpdateAsync(filter, update);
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

        public async Task<FullUserData> BlockUserAsync(string userId)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullUserData>.Update
                .Set(x => x.Blocked, true);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions { IsUpsert = false });
            return await _users.Find(filter).FirstOrDefaultAsync();
        }

        public async Task<FullUserData> UnblockUserAsync(string userId)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullUserData>.Update
                .Set(x => x.Blocked, false);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions { IsUpsert = false });
            return await _users.Find(filter).FirstOrDefaultAsync();
        }

        public async Task<FullUserData> FindUserAsync(string userId, CancellationToken cancellationToken = default)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            return await _users.Find(filter).FirstOrDefaultAsync(cancellationToken);
        }

        public async Task<FullUserData> AddLabelToUserAsync(string userId, string label)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullUserData>.Update
                .Set(x => x.Label, label.ToLowerInvariant());
            await _users.UpdateOneAsync(filter, query, new UpdateOptions { IsUpsert = false });
            return await _users.Find(filter).FirstOrDefaultAsync();
        }

        public async Task<FullUserData> AddCustomNameToUserAsync(string userId, string customName)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullUserData>.Update
                .Set(x => x.CustomName, customName);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions { IsUpsert = false });
            return await _users.Find(filter).FirstOrDefaultAsync();
        }

        public async Task<FullUserData> RemoveCustomNameFromUserAsync(string userId)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullUserData>.Update
                .Unset(x => x.CustomName);
            await _users.UpdateOneAsync(filter, query);
            return await _users.Find(filter).FirstOrDefaultAsync();
        }

        public async Task<FullUserData> RemoveLabelFromUserAsync(string userId)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullUserData>.Update
                .Unset(x => x.Label);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions { IsUpsert = false });
            return await _users.Find(filter).FirstOrDefaultAsync();
        }

        public async Task<IEnumerable<FullUserData>> GetUsersUnderLabelAsync(string label,
            CancellationToken cancellationToken = default)
        {
            var query = Builders<FullUserData>.Filter.Eq(x => x.Label, label);
            return await _users.Find(query).ToListAsync(cancellationToken);
        }

        public async Task SaveThreadAsync(SavedThread savedThread)
        {
            savedThread.SearchKeys = ThreadSearchKeys.Build(savedThread.CleanTitle, savedThread.Slug);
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

        // Thread list/search responses never need the per-bucket stats map (it grows by up to 144 entries a
        // day per thread); GetThreadAsync returns the full document for the stats endpoint.
        private static readonly ProjectionDefinition<SavedThread, SavedThread> ThreadListProjection =
            Builders<SavedThread>.Projection.Combine(
                Builders<SavedThread>.Projection.Exclude(x => x.Stats),
                Builders<SavedThread>.Projection.Exclude(x => x.SearchKeys));

        public async Task<List<SavedThread>> SearchThreadAsync(string searchString, int limit = 100,
            CancellationToken cancellationToken = default)
        {
            var sort = Builders<SavedThread>.Sort.Descending(x => x.Created);
            var result =
                await _threads.FindAsync(BuildThreadSearchFilter(searchString),
                    new FindOptions<SavedThread> { Sort = sort, Limit = limit, Projection = ThreadListProjection },
                    cancellationToken);
            
            return await result.ToListAsync(cancellationToken);
        }

        public async Task<IAsyncCursor<SavedThread>> SearchThreadCursorAsync(string searchString, int limit = 100,
            CancellationToken cancellationToken = default)
        {
            var sort = Builders<SavedThread>.Sort.Descending(x => x.Created);
            // BatchSize 1 so each match is sent as soon as Mongo finds it instead of waiting for a full batch.
            return await _threads.FindAsync(BuildThreadSearchFilter(searchString),
                new FindOptions<SavedThread>
                    { Sort = sort, Limit = limit, BatchSize = 1, Projection = ThreadListProjection },
                cancellationToken);
        }

        private FilterDefinition<SavedThread> BuildThreadSearchFilter(string searchString)
        {
            var searchFilterTitle =
                Builders<SavedThread>.Filter.Regex(x => x.CleanTitle,
                    new BsonRegularExpression($"/{searchString}/i"));
            var searchFilterSlug =
                Builders<SavedThread>.Filter.Regex(x => x.Slug,
                    new BsonRegularExpression($"/{searchString}/i"));
            var regexFilter = Builders<SavedThread>.Filter.Or(searchFilterTitle, searchFilterSlug);

            // The trigram prefilter is only a valid necessary condition once every thread has keys.
            if (!_threadSearchKeysReady || !ThreadSearchKeys.TryGetQueryKeys(searchString, out var keys))
                return regexFilter;

            return Builders<SavedThread>.Filter.And(
                Builders<SavedThread>.Filter.All(x => x.SearchKeys, keys),
                regexFilter);
        }

        public async Task<int> BackfillThreadSearchKeysAsync(CancellationToken cancellationToken = default)
        {
            const int batchSize = 500;
            var updated = 0;
            BsonValue lastId = null;

            while (true)
            {
                var filter = Builders<BsonDocument>.Filter.Exists("sk", false);
                if (lastId is not null)
                    filter = Builders<BsonDocument>.Filter.And(filter,
                        Builders<BsonDocument>.Filter.Gt("_id", lastId));

                var batch = await _threadsRaw.Find(filter)
                    .Sort(Builders<BsonDocument>.Sort.Ascending("_id"))
                    .Limit(batchSize)
                    .Project(Builders<BsonDocument>.Projection.Include("cT").Include("s"))
                    .ToListAsync(cancellationToken);
                if (batch.Count == 0) break;

                var writes = new List<WriteModel<BsonDocument>>(batch.Count);
                foreach (var doc in batch)
                {
                    var id = doc["_id"];
                    var cleanTitle = doc.GetValue("cT", BsonNull.Value);
                    var slug = doc.GetValue("s", BsonNull.Value);
                    var keys = ThreadSearchKeys.Build(
                        cleanTitle.IsString ? cleanTitle.AsString : null,
                        slug.IsString ? slug.AsString : null);

                    // Guarded on the fields the keys were computed from, so a concurrent save that changed them wins.
                    writes.Add(new UpdateOneModel<BsonDocument>(
                        Builders<BsonDocument>.Filter.And(
                            Builders<BsonDocument>.Filter.Eq("_id", id),
                            Builders<BsonDocument>.Filter.Eq("cT", cleanTitle),
                            Builders<BsonDocument>.Filter.Eq("s", slug)),
                        Builders<BsonDocument>.Update.Set("sk", new BsonArray(keys.Select(k => (BsonValue)k)))));
                }

                var result = await _threadsRaw.BulkWriteAsync(writes,
                    new BulkWriteOptions { IsOrdered = false }, cancellationToken);
                updated += (int)result.ModifiedCount;
                lastId = batch[^1]["_id"];

                if (batch.Count < batchSize) break;
            }

            _threadSearchKeysReady = true;
            return updated;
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
            var gte =
                Builders<SavedThread>.Filter.Gte(x => x.Created, DateTime.Now - timeSpan);
            var filterUnion = Builders<SavedThread>.Filter.And(gte, BuildThreadSearchFilter(search));
            var sort = Builders<SavedThread>.Sort.Descending(x => x.Created);
            var findOptions = new FindOptions<SavedThread> { Sort = sort, Limit = limit, Projection = ThreadListProjection };
            var result =
                await _threads.FindAsync(filterUnion, findOptions, cancellationToken);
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
            var gte =
                Builders<SavedThread>.Filter.Gte(x => x.Created, DateTime.Today);
            var filterUnion = Builders<SavedThread>.Filter.And(gte, BuildThreadSearchFilter(search));
            var sort = Builders<SavedThread>.Sort.Descending(x => x.Created);
            var findOptions = new FindOptions<SavedThread> { Sort = sort, Limit = limit, Projection = ThreadListProjection };
            var result =
                await _threads.FindAsync(filterUnion, findOptions, cancellationToken);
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
            var result = await _comments.FindAsync(filter, new FindOptions<Comment> { Sort = sort },
                cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }

        public async Task<List<Comment>> GetUserCommentsInHourAsync(CancellationToken cancellationToken,
            string userId, DateTime hourStartUtc)
        {
            // One hour of comments across all users is a small range on { comment.time: -1 }, far smaller than a
            // heavy user's full history on { comment.author.userId: 1 }. The index also returns newest-first,
            // so the sort is free.
            var filter = Builders<Comment>.Filter.And(
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, hourStartUtc),
                Builders<Comment>.Filter.Lt(x => x.CommentBody.Time, hourStartUtc.AddHours(1)),
                Builders<Comment>.Filter.Eq(x => x.CommentBody.Author.UserId, userId));
            var options = new FindOptions<Comment>
            {
                Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time),
                Hint = new BsonDocument("comment.time", -1)
            };
            using var cursor = await _comments.FindAsync(filter, options, cancellationToken);
            return await cursor.ToListAsync(cancellationToken);
        }

        public async Task<List<UserData>> SearchUsersAsync(string keyword, CancellationToken cancellationToken,
            bool ignoreHistoricNames = false,
            int limit = 100)
        {
            FilterDefinition<UserData> query;
            if (ignoreHistoricNames)
            {
                query = Builders<UserData>
                    .Filter.Or(
                        Builders<UserData>.Filter.Regex(x => x.LastKnownNames.DisplayName,
                            new BsonRegularExpression($"/{keyword}/i")),
                        Builders<UserData>.Filter.Regex(x => x.LastKnownNames.UserName,
                            new BsonRegularExpression($"/{keyword}/i")),
                        Builders<UserData>.Filter.Regex(x => x.CustomName,
                            new BsonRegularExpression($"/{keyword}/i"))
                    );
            }
            else
            {
                query = Builders<UserData>
                    .Filter.Regex(x => x.Keywords, new BsonRegularExpression($"/{keyword}/i"));
            }

            SortDefinition<UserData> sorting = Builders<UserData>.Sort.Descending(x => x.LastSeen);
            FindOptions<UserData> options = new FindOptions<UserData> { Limit = limit, Sort = sorting };
            IAsyncCursor<UserData> results = await _usersBase.FindAsync(query, options, cancellationToken);
            return await results.ToListAsync(cancellationToken);
        }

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
                RepliesByReplier = repliesByReplier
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

        public async Task AddRobotAsync(CancellationToken cancellationToken, DisqusCredential credential)
        {
            await _robots.InsertOneAsync(credential, new InsertOneOptions(), cancellationToken);
        }

        public async Task RemoveRobotAsync(CancellationToken cancellationToken, string apiKey)
        {
            await _robots.DeleteOneAsync(c => c.ApiKey == apiKey, cancellationToken);
        }

        public async Task<FullUserData> FlagbotUserAsync(CancellationToken cancellationToken, string userId)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullUserData>.Update
                .Set(x => x.Flagbot, true);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions { IsUpsert = false }, cancellationToken);
            return await _users.Find(filter).FirstOrDefaultAsync(cancellationToken);
        }

        public async Task<FullUserData> UnflagbotUserAsync(CancellationToken cancellationToken, string userId)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullUserData>.Update
                .Set(x => x.Flagbot, false);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions { IsUpsert = false }, cancellationToken);
            return await _users.Find(filter).FirstOrDefaultAsync(cancellationToken);
        }


        public async Task<List<FullUserData>> GetFlagbottedUsersAsync(CancellationToken cancellationToken)
        {
            var filter = Builders<FullUserData>.Filter.Eq(x => x.Flagbot, true);
            var results = await _users.FindAsync(filter, cancellationToken: cancellationToken);
            return await results.ToListAsync(cancellationToken);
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
    }
}