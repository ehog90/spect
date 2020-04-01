using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Enums;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using MongoDB.Bson;
using MongoDB.Driver;

namespace DisqusFinderCore.Services
{
    public class MongoDao : IMongoDao
    {
        private static readonly TextSearchOptions TextSearchOpts = new TextSearchOptions
            {CaseSensitive = false, DiacriticSensitive = false, Language = "none"};

        private static readonly TimeSpan TtlTimeSpan = TimeSpan.FromDays(20);
        private readonly IMongoCollection<FirebaseRegistration> _firebaseRegistrations;
        private readonly IMongoCollection<Comment> _regorings;
        private readonly IMongoCollection<CommentWithMatch> _savedComments;
        private readonly IMongoCollection<Comment> _savedCommentsAll;
        private readonly IMongoCollection<Comment> _savedCommentsBase;
        private readonly IMongoCollection<Comment> _savedCommentsTtl;
        private readonly IMongoCollection<MediaWithComments> _savedMedia;
        private readonly IMongoCollection<CommentWithPaste> _similarities;
        private readonly IMongoCollection<StatisticsEntry> _statistics;
        private readonly IMongoCollection<StatisticsEntry> _statisticsTtl;
        private readonly IMongoCollection<FullExtendedUserData> _users;
        private readonly IMongoCollection<ExtendedUserData> _usersBase;
        private readonly IMongoCollection<UserForumAcivity> _usersForumActivity;
        private readonly IMongoCollection<WatchedForum> _watchedForums;
        private readonly IMongoCollection<WatchRule> _watchRules;
        private readonly IMongoCollection<SavedThread> _threads;
        private readonly IMongoCollection<SavedVote> _votes;
        private readonly IMongoCollection<SpectPreference> _preferences;


        public MongoDao()
        {
            IMongoClient client = new MongoClient("mongodb://localhost:27017");
            var database = client.GetDatabase("disqus-finder-dotnet");
            _regorings = database.GetCollection<Comment>("regorings");
            _similarities = database.GetCollection<CommentWithPaste>("similar-comments");
            _statistics = database.GetCollection<StatisticsEntry>("statistics");
            _statisticsTtl = database.GetCollection<StatisticsEntry>("statistics-ttl");
            _watchRules = database.GetCollection<WatchRule>("watch-rules");
            _savedComments = database.GetCollection<CommentWithMatch>("saved-comments");
            _savedCommentsBase = database.GetCollection<Comment>("saved-comments");
            _savedCommentsTtl = database.GetCollection<Comment>("comments-ttl");
            _savedCommentsAll = database.GetCollection<Comment>("comments-all");
            _firebaseRegistrations = database.GetCollection<FirebaseRegistration>("firebase-regs");
            _users = database.GetCollection<FullExtendedUserData>("users");
            _usersBase = database.GetCollection<ExtendedUserData>("users");
            _usersForumActivity = database.GetCollection<UserForumAcivity>("users");
            _savedMedia = database.GetCollection<MediaWithComments>("saved-media-comments");
            _watchedForums = database.GetCollection<WatchedForum>("watched-forums");
            _threads = database.GetCollection<SavedThread>("threads");
            _votes = database.GetCollection<SavedVote>("votes");
            _preferences = database.GetCollection<SpectPreference>("preferences");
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

            return (await query).ToList();
        }

        public async Task<IEnumerable<Comment>> SearchCommentsIn(
            CommentsDataSource dataSource,
            SearchCriteria searchCriteria,
            DateTime? from = null,
            DateTime? to = null,
            int limit = 100,
            int offset = 0)
        {
            var cursor = await GetCommentSearchCursor(dataSource, searchCriteria, new List<string>(), from, to,
                limit, offset);
            var list = await cursor.ToListAsync();
            if (dataSource == CommentsDataSource.SELECTIVE_PERMANENT)
                return list.GroupBy(x => x.CommentBody.DisqusId).Select(x => x.First()).ToList();

            return list;
        }

        public async Task<IAsyncCursor<Comment>> SearchCommentsInCursored(
            CommentsDataSource dataSource,
            SearchCriteria searchCriteria,
            List<string> userIds,
            DateTime? from = null,
            DateTime? to = null,
            int limit = 100,
            int offset = 0,
            int batchSize = 0)
        {
            return await GetCommentSearchCursor(dataSource, searchCriteria, userIds, from, to,
                limit, offset, batchSize);
        }

        public async Task<IAsyncCursor<Comment>> SearchCommentsCursored(
            CancellationToken cancellationToken,
            CommentsDataSource commentsDataSource,
            CommentSearchTextContains contains,
            List<string> userIds,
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

            var findOptions = new FindOptions<Comment>();
            if (limit != 0) findOptions.Limit = limit;
            if (offset != 0) findOptions.Skip = offset;
            if (batchSize != 0) findOptions.BatchSize = batchSize;
            findOptions.Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            var dataSource = commentsDataSource == CommentsDataSource.TTL ? _savedCommentsTtl : _savedCommentsAll;
            return await dataSource.FindAsync(filter,
                findOptions, cancellationToken);
        }


        public Task<IAsyncCursor<Comment>> GetAllCommentsCursoredAsync(TimeSpan timeSpan)
        {
            var filter = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now.Subtract(timeSpan));
            return _savedCommentsTtl.FindAsync(filter, new FindOptions<Comment> {BatchSize = 5});
        }

        public Comment GetCommentsByThreadId(string threadId)
        {
            return _savedCommentsTtl.Find(x => x.ThreadBody.ThreadId == threadId).FirstOrDefault() ??
                   _regorings.Find(x => x.ThreadBody.ThreadId == threadId).FirstOrDefault() ??
                   _savedComments.Find(x => x.ThreadBody.ThreadId == threadId).FirstOrDefault();
        }

        public async Task<IEnumerable<Comment>> GetCommentsFromWatchedUserCursorAsync(string userId, int limit = 100,
            int offset = 0)
        {
            var allUserIds = (await GetAllUsersRelatedTo(userId)).Select(x => x.UserId).ToHashSet();
            var filter = Builders<CommentWithMatch>.Filter
                .And(
                    Builders<CommentWithMatch>.Filter.Eq(x => x.MatchInformation.MatchType, MatchType.USER),
                    Builders<CommentWithMatch>.Filter.In(x => x.CommentBody.Author.UserId, allUserIds)
                );

            var query = _savedComments
                .Find(filter);

            if (limit != 0) query = query.Limit(limit);

            if (offset != 0) query = query.Skip(offset);

            return query.SortByDescending(x => x.CommentBody.Time).ToEnumerable();
        }

        public async Task<IAsyncCursor<CommentWithMatch>> GetAllCommentsFromWatchedUserAsync(string userId)
        {
            var allUserIds = (await GetAllUsersRelatedTo(userId)).Select(x => x.UserId).ToHashSet();
            var filter = Builders<CommentWithMatch>.Filter
                .And(
                    Builders<CommentWithMatch>.Filter.Gt(x => x.MatchInformation.MatchType, MatchType.USER),
                    Builders<CommentWithMatch>.Filter.Eq(x => x.MatchInformation.MatchType, MatchType.USER),
                    Builders<CommentWithMatch>.Filter.In(x => x.CommentBody.Author.UserId, allUserIds)
                );

            return _savedComments.Find(filter).SortByDescending(x => x.CommentBody.Time).ToCursor();
        }

        public async Task<IAsyncCursor<Comment>> GetAllCommentsFromWatchedUserAllAsync(string userId, TimeSpan timeSpan,
            int limit)
        {
            var oldestPossible = DateTime.Now.Subtract(timeSpan);
            var allUserIds = (await GetAllUsersRelatedTo(userId)).Select(x => x.UserId).ToHashSet();
            var userIdFilter = Builders<CommentWithMatch>.Filter.In(x => x.CommentBody.Author.UserId, allUserIds);
            var timeFilter = Builders<CommentWithMatch>.Filter.Gte(x => x.CommentBody.Time, oldestPossible);
            var filter = Builders<CommentWithMatch>.Filter.And(userIdFilter, timeFilter);

            return _savedComments.Find(filter).Limit(limit).SortByDescending(x => x.CommentBody.Time).ToCursor();
        }

        public IAsyncCursor<Comment> GetAllCommentsMatchesAsync(IEnumerable<string> keywords, bool containsAll = false)
        {
            var filterDefinitions = keywords.Select(x =>
                Builders<Comment>.Filter.Regex(y => y.CommentBody.Message.Raw, $"/{x}/is"));
            var filter = containsAll
                ? Builders<Comment>.Filter.And(filterDefinitions)
                : Builders<Comment>.Filter.Or(filterDefinitions);
            return _savedCommentsAll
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

        public async Task<IEnumerable<CommentWithPastes>> GetPastesAsync(int limit = 100)
        {
            var groups = _similarities.Find(x => true).SortByDescending(x => x.CommentBody.Time).Limit(limit)
                .ToEnumerable().GroupBy(x => x.SimilarTo).ToList();
            // This is a temporary workaround
            var originalCommentsQuery = Builders<Comment>.Filter.In(x => x.Id, groups.Select(x => x.Key));
            var originalCommentsQueryOtherSource =
                Builders<CommentWithMatch>.Filter.In(x => x.Id, groups.Select(x => x.Key));
            var originalComments =
                await _savedCommentsAll.Find(originalCommentsQuery).Limit(groups.Count).ToListAsync();
            var originalCommentsFromOtherSource =
                await _savedComments.Find(originalCommentsQueryOtherSource).Limit(groups.Count).ToListAsync();

            var allOriginalComments = new List<Comment>(originalComments);
            allOriginalComments.AddRange(originalCommentsFromOtherSource);

            return groups.Select(group =>
            {
                return new CommentWithPastes
                {
                    OriginalComment = allOriginalComments.FirstOrDefault(c => c.Id == group.Key),
                    SimilarComments = group.OrderByDescending(x => x.CommentBody.Time)
                };
            }).OrderByDescending(group =>
            {
                var lastComment = group.SimilarComments.FirstOrDefault();
                return lastComment?.CommentBody.Time ?? group.OriginalComment.CommentBody.Time;
            });
        }

        public async Task<List<Comment>> GetOwnCommentsAsync(CancellationToken cancellationToken)
        {
            var aggregationPipeline = new[]
            {
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            {"comment.author.userId", OwnIds.REGOR_ID},
                            {
                                "$expr", new BsonDocument
                                {
                                    {
                                        "$gte", new BsonArray
                                        {
                                            new BsonDocument {{"$strLenCP", "$comment.message.raw"}},
                                            15
                                        }
                                    }
                                }
                            }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$group", new BsonDocument
                        {
                            {"_id", "$comment.message.hash"},
                            {"comment", new BsonDocument {{"$first", "$comment"}}},
                            {"forum", new BsonDocument {{"$first", "$forum"}}},
                            {"thread", new BsonDocument {{"$first", "$thread"}}},
                            {"objectId", new BsonDocument {{"$first", "$_id"}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$sort", new BsonDocument("comment.time", -1)
                    }
                },
                new BsonDocument
                {
                    {
                        "$project",
                        new BsonDocument
                        {
                            {"_id", "$objectId"},
                            {"comment", 1},
                            {"thread", 1},
                            {"forum", 1}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$limit", 3000
                    }
                }
            };
            var query = await _savedComments.AggregateAsync<Comment>(aggregationPipeline,
                cancellationToken: cancellationToken);
            return query.ToList();
        }

        public List<Comment> GetOwnComments(CancellationToken cancellationToken)
        {
            var aggregationPipeline = new[]
            {
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            {"comment.author.userId", OwnIds.REGOR_ID},
                            {
                                "$expr", new BsonDocument
                                {
                                    {
                                        "$gte", new BsonArray
                                        {
                                            new BsonDocument {{"$strLenCP", "$comment.message.raw"}},
                                            15
                                        }
                                    }
                                }
                            }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$group", new BsonDocument
                        {
                            {"_id", "$comment.message.hash"},
                            {"comment", new BsonDocument {{"$first", "$comment"}}},
                            {"forum", new BsonDocument {{"$first", "$forum"}}},
                            {"thread", new BsonDocument {{"$first", "$thread"}}},
                            {"objectId", new BsonDocument {{"$first", "$_id"}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$sort", new BsonDocument("comment.time", -1)
                    }
                },
                new BsonDocument
                {
                    {
                        "$project",
                        new BsonDocument
                        {
                            {"_id", "$objectId"},
                            {"comment", 1},
                            {"thread", 1},
                            {"forum", 1}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$limit", 3000
                    }
                }
            };
            var query = _savedComments.Aggregate<Comment>(aggregationPipeline,
                cancellationToken: cancellationToken);
            return query.ToList();
        }

        
        public async Task<WatchRuleAndStat> GetForumStatisticsAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan,
            StatisticsType forumStatType = StatisticsType.OVERALL, string slug = "")
        {
            var oldestPossible = DateTime.Now.Subtract(timeSpan);
            if (forumStatType == StatisticsType.OVERALL)
                return new WatchRuleAndStat(null,
                    _statisticsTtl.Find(x => x.StatType == StatisticsType.OVERALL && x.Time > oldestPossible)
                        .ToEnumerable().OrderBy(x => x.Time));

            var watchRule = _watchRules.Find(x => x.Slug == slug).SingleOrDefault();
            if (watchRule == null) throw new Exception("Watch rule not found!");

            var results = await _statisticsTtl.FindAsync(x =>
                x.StatType == StatisticsType.WATCH_RULE && x.WatchRuleId == watchRule.Id &&
                x.Time > oldestPossible, cancellationToken: cancellationToken);

            return new WatchRuleAndStat(watchRule, results.ToList().OrderBy(x => x.Time));
        }

        public async Task<List<MediaWithComments>> GetSavedMediaAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan, int limit = 0, int offset = 0)
        {
            var earliestDate = DateTime.Now.Subtract(timeSpan);
            var sort = Builders<MediaWithComments>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<MediaWithComments>().AddLimitAndOffset(limit, offset);
            findOptions.Sort = sort;
            return (await _savedMedia.FindAsync(x => x.LastTime >= earliestDate, findOptions, cancellationToken))
                .ToList();
        }

        public async Task<IAsyncCursor<MediaWithComments>> GetSavedMediaCursoredAsync(
            CancellationToken cancellationToken, TimeSpan timeSpan, int limit = 0,
            int offset = 0)
        {
            var earliestDate = DateTime.Now.Subtract(timeSpan);
            var sort = Builders<MediaWithComments>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<MediaWithComments>().AddLimitAndOffset(limit, offset);
            findOptions.Sort = sort;
            findOptions.BatchSize = 1;
            return await _savedMedia.FindAsync(x => x.LastTime >= earliestDate, findOptions, cancellationToken);
        }

        public async Task<List<MediaWithComments>> GetSavedMediaByUserIdAsync(CancellationToken cancellationToken,
            string userId, int limit = 0,
            int offset = 0)
        {
            var filter =
                Builders<MediaWithComments>.Filter.AnyEq(x => x.UsersPostedThis, userId);
            var sort = Builders<MediaWithComments>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<MediaWithComments>().AddLimitAndOffset(limit, offset);
            findOptions.Sort = sort;
            return (await _savedMedia.FindAsync(filter, findOptions, cancellationToken)).ToList();
        }

        public async Task<IAsyncCursor<MediaWithComments>> GetSavedMediaByUserIdCursoredAsync(
            CancellationToken cancellationToken, string userId,
            int limit = 0,
            int offset = 0)
        {
            var filter =
                Builders<MediaWithComments>.Filter.AnyEq(x => x.UsersPostedThis, userId);
            var sort = Builders<MediaWithComments>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<MediaWithComments>().AddLimitAndOffset(limit, offset);
            findOptions.Sort = sort;
            findOptions.BatchSize = 1;
            return await _savedMedia.FindAsync(filter, findOptions, cancellationToken);
        }

        public async Task<MediaWithComments> GetSavedMediaByIdAsync(string name)
        {
            return await _savedMedia.Find(x => x.Name == name).SingleOrDefaultAsync();
        }

        public async Task<List<WatchRule>> GetWatchRulesAsync()
        {
            var sorting = Builders<WatchRule>.Sort.Ascending(x => x.Name);
            var findOptions = new FindOptions<WatchRule> {Sort = sorting};
            return (await _watchRules.FindAsync(x => true, findOptions)).ToList();
        }

        public IEnumerable<Comment> GetCommentsForWatchRule(string slug, TimeSpan timeSpan, int limit)
        {
            var oldestPossible = DateTime.Now.Subtract(timeSpan);
            var watchRule = _watchRules.Find(x => x.Slug == slug).SingleOrDefault();
            if (watchRule == null) throw new Exception("Watch rule not found!");

            return _savedComments
                .Find(x => x.MatchInformation.MatchType == MatchType.WATCH_RULE &&
                           x.MatchInformation.MatchId == watchRule.Id && x.CommentBody.Time > oldestPossible)
                .SortByDescending(x => x.CommentBody.Time)
                .Limit(limit).ToEnumerable();
        }

        public IEnumerable<FirebaseRegistration> GetFirebaseRegistrations()
        {
            return _firebaseRegistrations.Find(x => true).SortByDescending(x => x.LastSeen).ToEnumerable();
        }

        public FirebaseRegistration GetFirebaseRegistration(string regId)
        {
            return _firebaseRegistrations.Find(x => x.RegistrationId == regId).SingleOrDefault();
        }

        public void UpsertFirebaseRegistration(FirebaseRegistration registration)
        {
            try
            {
                var filter =
                    Builders<FirebaseRegistration>.Filter.Eq(r => r.RegistrationId, registration.RegistrationId);
                var options = new UpdateOptions {IsUpsert = true};
                _firebaseRegistrations.ReplaceOne(filter, options: options, replacement: registration);
            }
            catch (Exception exception)
            {
                throw new Exception("Firebase Registration not found!");
            }
        }

        public FirebaseCheckResponse TouchFirebaseRegistration(string regId)
        {
            var registration = GetFirebaseRegistration(regId);
            if (registration != null)
            {
                var oldTime = registration.LastSeen;
                registration.LastSeen = DateTime.Now;
                var filter =
                    Builders<FirebaseRegistration>.Filter.Eq(r => r.RegistrationId, registration.RegistrationId);
                var options = new UpdateOptions {IsUpsert = true};
                _firebaseRegistrations.ReplaceOne(filter, options: options, replacement: registration);
                return new FirebaseCheckResponse {Exists = true, LastTouch = oldTime};
            }

            return new FirebaseCheckResponse {Exists = false, LastTouch = null};
        }

        public void RemoveFirebaseRegistration(string regId)
        {
            _firebaseRegistrations.DeleteOne(x => x.RegistrationId == regId);
        }


        public void AddOrReplaceWatchRule(WatchRule watchRule)
        {
            var filter = Builders<WatchRule>.Filter.Eq(s => s.Name, watchRule.Name);
            var options = new UpdateOptions {IsUpsert = true};
            _watchRules.ReplaceOne(filter, options: options, replacement: watchRule);
        }


        public void RemoveWatchRule(string slug)
        {
            _watchRules.DeleteOne(x => x.Slug == slug);
        }

        public async Task SaveCommentToRegoringsAsync(Comment comment)
        {
            try
            {
                await _regorings.InsertOneAsync(comment);
            }
            catch (Exception e)
            {
                // ignored
            }
        }


        public async Task SaveCommentAsync(Comment comment)
        {
            try
            {
                await _savedCommentsTtl.InsertOneAsync(comment);
                await _savedCommentsAll.InsertOneAsync(comment);
            }
            catch (Exception e)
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
            catch (Exception e)
            {
                // ignored
            }
        }

        public async Task SaveCommentWithSimilarityAsync(CommentWithPaste commentWithPaste)
        {
            try
            {
                await _similarities.InsertOneAsync(commentWithPaste);
            }
            catch (Exception e)
            {
                // ignored
            }
        }

        public async Task EnrichStatsWithEmptyEntriesAsync()
        {
            var watchRules = GetWatchRules().ToList();
            watchRules.Add(null);
            var forums = await GetActiveWatchedForumsAsync();
            var time = DateTime.Now.RemoveSecondsAndMilliseconds();
            foreach (var watchRule in watchRules)
            {
                var filterDefinitions = new List<FilterDefinition<StatisticsEntry>>();
                filterDefinitions.Add(new FilterDefinitionBuilder<StatisticsEntry>().Eq(x => x.Time, time));
                filterDefinitions.Add(
                    new FilterDefinitionBuilder<StatisticsEntry>().Eq(x => x.WatchRuleId,
                        watchRule?.Id ?? ObjectId.Empty));
                filterDefinitions.Add(
                    new FilterDefinitionBuilder<StatisticsEntry>().Eq(x => x.StatType,
                        watchRule == null ? StatisticsType.OVERALL : StatisticsType.WATCH_RULE));
                var allFilterDefs = new FilterDefinitionBuilder<StatisticsEntry>().And(filterDefinitions);
                var updateDefinitions = new List<UpdateDefinition<StatisticsEntry>>();
                foreach (var watchedForum in forums)
                {
                    var ud = new UpdateDefinitionBuilder<StatisticsEntry>().Inc($"entries.{watchedForum.DisqusID}", 0);
                    updateDefinitions.Add(ud);
                }

                var allUpdateDefs = new UpdateDefinitionBuilder<StatisticsEntry>().Combine(updateDefinitions);
                _statistics.UpdateOne(allFilterDefs, allUpdateDefs, new UpdateOptions {IsUpsert = true});
                _statisticsTtl.UpdateOne(allFilterDefs, allUpdateDefs, new UpdateOptions {IsUpsert = true});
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
            await _statistics.UpdateOneAsync(allFilterDefs, allUpdateDefs, new UpdateOptions {IsUpsert = true});
            await _statisticsTtl.UpdateOneAsync(allFilterDefs, allUpdateDefs, new UpdateOptions {IsUpsert = true});
        }

        public void AddSavedMedia(MediaWithComments mediaWithComments, Comment comment)
        {
            var newSavedComment = comment.Clone();
            newSavedComment.Id = ObjectId.Empty;
            var filter = Builders<MediaWithComments>.Filter.Eq(s => s.Name, mediaWithComments.Name);
            var update = Builders<MediaWithComments>.Update
                .AddToSet(p => p.Comments, newSavedComment)
                .AddToSet(m => m.UsersPostedThis, comment.CommentBody.Author.UserId)
                .Set(x => x.LastTime, mediaWithComments.LastTime)
                .Set(x => x.IsAnimated, mediaWithComments.IsAnimated)
                .Set(x => x.Author, mediaWithComments.Author)
                .Set(x => x.Extension, mediaWithComments.Extension)
                .Set(x => x.Name, mediaWithComments.Name)
                .Set(x => x.Extension, mediaWithComments.Extension)
                .Set(x => x.MediaInfo, mediaWithComments.MediaInfo)
                .Set(x => x.LastForum, mediaWithComments.LastForum)
                .Set(x => x.Size, mediaWithComments.Size);
            _savedMedia.UpdateOne(filter, update, new UpdateOptions {IsUpsert = true});
        }

        public async Task AddSavedMediaAsync(MediaWithComments mediaWithComments, Comment comment)
        {
            var newSavedComment = comment.Clone();
            newSavedComment.Id = ObjectId.Empty;
            var filter = Builders<MediaWithComments>.Filter.Eq(s => s.Name, mediaWithComments.Name);
            var update = Builders<MediaWithComments>.Update
                .AddToSet(p => p.Comments, newSavedComment)
                .AddToSet(m => m.UsersPostedThis, comment.CommentBody.Author.UserId)
                .Set(x => x.LastTime, mediaWithComments.LastTime)
                .Set(x => x.IsAnimated, mediaWithComments.IsAnimated)
                .Set(x => x.Author, mediaWithComments.Author)
                .Set(x => x.Extension, mediaWithComments.Extension)
                .Set(x => x.Name, mediaWithComments.Name)
                .Set(x => x.Extension, mediaWithComments.Extension)
                .Set(x => x.MediaInfo, mediaWithComments.MediaInfo)
                .Set(x => x.LastForum, mediaWithComments.LastForum)
                .Set(x => x.Size, mediaWithComments.Size);
            await _savedMedia.UpdateOneAsync(filter, update, new UpdateOptions {IsUpsert = true});
        }

        public IEnumerable<RecentActiveEntry> GetRecentActiveUsers()
        {
            var aggregationPipeline = new[]
            {
                new BsonDocument
                {
                    {
                        "$sort", new BsonDocument("comment.time", -1)
                    }
                },
                new BsonDocument
                {
                    {
                        "$match",
                        new BsonDocument
                        {
                            {
                                "comment.time",
                                new BsonDocument {{"$gt", new BsonDateTime(DateTime.Now.AddMinutes(-10))}}
                            }
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$group", new BsonDocument
                        {
                            {"_id", "$comment.author.userId"},
                            {
                                "comments", new BsonDocument
                                {
                                    {
                                        "$push", new BsonDocument
                                        {
                                            {"forum", "$forum"},
                                            {"comment", "$comment"}
                                        }
                                    }
                                }
                            },
                            {
                                "knownAs", new BsonDocument
                                {
                                    {"$addToSet", "$comment.author"}
                                }
                            },
                            {"lastComment", new BsonDocument {{"$max", "$comment.time"}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$project",
                        new BsonDocument
                        {
                            {"userId", "$_id"},
                            {"comments", 1},
                            {"knownAs", 1},
                            {"_id", 0},
                            {"lastComment", 1}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$sort",
                        new BsonDocument
                        {
                            {"lastComment", -1}
                        }
                    }
                }
            };
            return _savedCommentsTtl.Aggregate<RecentActiveEntry>(aggregationPipeline).ToEnumerable();
        }

        public async Task<IEnumerable<WatchedForum>> GetAllWatchedForumsAsync()
        {
            return (await _watchedForums.FindAsync(x => true)).ToEnumerable();
        }

        public async Task<List<WatchedForum>> GetActiveWatchedForumsAsync()
        {
            return (await _watchedForums.FindAsync(x => !x.Deactivated)).ToList();
        }

        public async Task<WatchedForum> GetWatchedForumAsync(string disqusId)
        {
            return (await _watchedForums.FindAsync(x => x.DisqusID == disqusId)).FirstOrDefault();
        }

        public async Task AddOrModifyWatchedForumAsync(WatchedForum watchedForum)
        {
            var filter = Builders<WatchedForum>.Filter.Eq(x => x.DisqusID, watchedForum.DisqusID);
            await _watchedForums.ReplaceOneAsync(filter, watchedForum, new UpdateOptions {IsUpsert = true});
        }

        public async Task DeleteWatchedForumAsync(string disqusId)
        {
            await _watchedForums.DeleteOneAsync(x => x.DisqusID == disqusId);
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

        public async Task<IEnumerable<Comment>> GetUserCommentsForHourAsync(IEnumerable<string> userIds,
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
            var sort = Builders<CommentWithMatch>.Sort.Descending(
                x => x.CommentBody.Time
            );
            return _savedComments.Find(query).Sort(sort).ToEnumerable();
        }

        public async Task<IEnumerable<Comment>> GetUserCommentsForHourFromAllCommentsAsync(IEnumerable<string> userIds,
            DateTime dateTime,
            string forumId = null)
        {
            var starting = new DateTime(dateTime.Year, dateTime.Month, dateTime.Day, dateTime.Hour, 0, 0);
            var end = starting.AddHours(1);
            var filters = new List<FilterDefinition<Comment>>
            {
                Builders<Comment>.Filter.In(x => x.CommentBody.Author.UserId, userIds)
            };
            filters.Add(Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, starting));
            filters.Add(Builders<Comment>.Filter.Lt(x => x.CommentBody.Time, end));
            if (forumId != null) filters.Add(Builders<Comment>.Filter.Eq(x => x.ForumId, forumId));

            var query = Builders<Comment>.Filter.And(filters);
            var sort = Builders<Comment>.Sort.Descending(
                x => x.CommentBody.Time
            );
            return _savedCommentsAll.Find(query).Sort(sort).ToEnumerable();
        }

        public async Task<List<FullExtendedUserData>> GetOutdatedUsersAsync()
        {
            var query = Builders<FullExtendedUserData>.Filter.And(
                Builders<FullExtendedUserData>.Filter.Ne(x => x.Status, EntityStatus.DELETED),
                Builders<FullExtendedUserData>.Filter.Or(
                    Builders<FullExtendedUserData>.Filter.Exists(x => x.Updated, false),
                    Builders<FullExtendedUserData>.Filter.Lte(x => x.Updated, DateTime.Now.AddDays(-1))
                )
            );
            return await _users.Find(query).ToListAsync();
        }

        public async Task<bool> IsUserSavedAsync(string userId)
        {
            var query = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            return await _users.Find(query).AnyAsync();
        }

        public async Task UpdateUserStatisticsAsync(Comment comment)
        {
            var hour = ((DateTimeOffset) comment.CommentBody.Time.RemoveSecondsAndMilliseconds()).ToUnixTimeSeconds();
            var basePathForNames = $"abf.{comment.ForumId}.{comment.CommentBody.Author.HashAuthor()}";
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, comment.CommentBody.Author.UserId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.LastKnownNames,
                    new Names
                    {
                        UserName = comment.CommentBody.Author.UserName,
                        DisplayName = comment.CommentBody.Author.DisplayName
                    })
                .AddToSetEach(x => x.Keywords,
                    new[] {comment.CommentBody.Author.UserName, comment.CommentBody.Author.DisplayName})
                .Set($"{basePathForNames}.d", comment.CommentBody.Author.DisplayName)
                .Set($"{basePathForNames}.u", comment.CommentBody.Author.UserName)
                .Set($"{basePathForNames}.la", comment.CommentBody.Time)
                .Set(x => x.LastSeen, comment.CommentBody.Time)
                .Inc($"hs.{hour}.{comment.ForumId}", 1)
                .Inc($"hs.{hour}._all", 1)
                .Inc($"{basePathForNames}.c", 1);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = true});
        }

        public async Task UpsertUserAsync(string userId, DisqusUser disqusUser, EntityStatus status)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            if (disqusUser != null)
            {
                var userBenchmark = new UserBenchmark
                {
                    Reputation = disqusUser.Reputation,
                    At = DateTime.Now,
                    Label = disqusUser.ReputationLabel,
                    Likes = disqusUser.LikesNumber,
                    Posts = disqusUser.PostNumber
                };
                var query = Builders<FullExtendedUserData>.Update
                    .Set(x => x.Status, status)
                    .Set(x => x.Updated, DateTime.Now)
                    .Set(x => x.Benchmark, userBenchmark)
                    .Set(x => x.About, disqusUser.About)
                    .Set(x => x.JoinDate, disqusUser.JoinDate)
                    .AddToSetEach(x => x.Keywords, new[] {disqusUser.UserName, disqusUser.DisplayName})
                    .Set(x => x.LastKnownNames,
                        new Names {UserName = disqusUser.UserName, DisplayName = disqusUser.DisplayName})
                    .Push(x => x.BenchmarkHistory, userBenchmark);
                await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = true});
            }
            else
            {
                var query = Builders<FullExtendedUserData>.Update
                    .Set(x => x.Updated, DateTime.Now)
                    .Set(x => x.Status, status);
                await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = true});
            }
        }

        public async Task<FullExtendedUserData> WatchUserAsync(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Watched, true);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> UnwatchUserAsync(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Watched, false);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> BlockUserAsync(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Blocked, true);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> UnblockUserAsync(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Blocked, false);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public FullExtendedUserData FindUser(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> AddLabelToUserAsync(string userId, string label)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Label, label.ToLowerInvariant());
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> AddCustomNameToUserAsync(string userId, string customName)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.CustomName, customName);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> RemoveCustomNameFromUserAsync(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Unset(x => x.CustomName);
            await _users.UpdateOneAsync(filter, query);
            return await _users.Find(filter).SingleOrDefaultAsync();
        }

        public async Task<FullExtendedUserData> RemoveLabelFromUserAsync(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Unset(x => x.Label);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }


        public List<ExtendedUserData> GetWatchedUsers()
        {
            var query = Builders<ExtendedUserData>.Filter.And(
                Builders<ExtendedUserData>.Filter.Ne(x => x.Status, EntityStatus.DELETED),
                Builders<ExtendedUserData>.Filter.Eq(x => x.Watched, true)
            );
            return _usersBase.Find(query).ToList();
        }

        public async Task<SortedSet<string>> GetWatchedUserIdsIncludeLabelledAsync()
        {
            var watchedUsers = await GetWatchedUsersAsync();
            var labels = watchedUsers.Where(x => !string.IsNullOrEmpty(x.Label)).Select(x => x.Label);
            var labelledQuery = Builders<ExtendedUserData>.Filter.And(
                Builders<ExtendedUserData>.Filter.Eq(x => x.Status, EntityStatus.ALIVE),
                Builders<ExtendedUserData>.Filter.In(x => x.Label, labels)
            );
            var labelledUsers = (await _usersBase.FindAsync(labelledQuery)).ToEnumerable();
            var allWatchedProfiles = new SortedSet<string>();

            foreach (var watchedUser in watchedUsers) allWatchedProfiles.Add(watchedUser.UserId);

            foreach (var labelledUser in labelledUsers) allWatchedProfiles.Add(labelledUser.UserId);

            return allWatchedProfiles;
        }

        public async Task<IEnumerable<ExtendedUserData>> BulkFindUsersAsync(IEnumerable<string> userIds)
        {
            var query = Builders<ExtendedUserData>.Filter.In(x => x.UserId, userIds);
            return await _usersBase.Find(query).ToListAsync();
        }

        public async Task<IAsyncCursor<ExtendedUserData>> BulkFindUsersCursoredAsync(IEnumerable<string> userIds)
        {
            var query = Builders<ExtendedUserData>.Filter.In(x => x.UserId, userIds);
            return await _usersBase.FindAsync(query, new FindOptions<ExtendedUserData> {BatchSize = 1});
        }

        public async Task<IEnumerable<FullExtendedUserData>> GetUsersUnderLabelAsync(string label)
        {
            var query = Builders<FullExtendedUserData>.Filter.Eq(x => x.Label, label);
            return await _users.Find(query).ToListAsync();
        }

        public async Task MigrateMediaAsync()
        {
            var filter = new BsonDocument();
            var options = new FindOptions
            {
                BatchSize = 10,
                NoCursorTimeout = true
            };
            var cursor = await _savedMedia.Find(filter, options).ToCursorAsync();

            while (cursor.MoveNext())
                foreach (var savedMedia in cursor.Current)
                {
                    var sq = Builders<MediaWithComments>.Filter.Eq(x => x.Name, savedMedia.Name);
                    var uq = Builders<MediaWithComments>.Update.AddToSetEach(x => x.UsersPostedThis,
                        savedMedia.Comments.Select(x => x.CommentBody.Author.UserId));
                    await _savedMedia.UpdateOneAsync(sq, uq);
                }
        }

        public async Task SaveThreadAsync(SavedThread savedThread)
        {
            await _threads.InsertOneAsync(savedThread);
        }

        public async Task UpdateThreadLastPushAsync(string threadId, DateTime lastPush)
        {
            var filter = Builders<SavedThread>.Filter.Eq(s => s.ThreadId, threadId);
            var update = Builders<SavedThread>.Update
                .Set(x => x.LastPush, lastPush);
            await _threads.UpdateOneAsync(filter, update, new UpdateOptions {IsUpsert = false});
        }

        public async Task<SavedThread> GetThreadAsync(string threadId)
        {
            return await _threads.Find(t => t.ThreadId == threadId).SingleOrDefaultAsync();
        }

        public async Task<List<SavedThread>> SearchThreadAsync(string searchString, int limit = 100)
        {
            var searchFilterTitle =
                Builders<SavedThread>.Filter.Regex(x => x.CleanTitle,
                    new BsonRegularExpression($"/{searchString}/i"));
            var searchFilterSlug =
                Builders<SavedThread>.Filter.Regex(x => x.Slug,
                    new BsonRegularExpression($"/{searchString}/i"));
            var filterUnion = Builders<SavedThread>.Filter.Or(searchFilterTitle, searchFilterSlug);
            var sort = Builders<SavedThread>.Sort.Descending(x => x.Created);
            var result =
                await _threads.FindAsync(filterUnion, new FindOptions<SavedThread> {Sort = sort, Limit = limit});
            return await result.ToListAsync();
        }

        public async Task<List<SavedThread>> GetLastThreadsAsync(TimeSpan timeSpan)
        {
            var gte =
                Builders<SavedThread>.Filter.Gte(x => x.Created, DateTime.Now - timeSpan);
            var sort = Builders<SavedThread>.Sort.Ascending(x => x.ForumId).Descending(x => x.Created);
            var result =
                await _threads.FindAsync(gte, new FindOptions<SavedThread> {Sort = sort});
            return await result.ToListAsync();
        }

        public async Task<List<SavedThread>> GetLastActiveThreadsAsync(TimeSpan timeSpan)
        {
            var gte =
                Builders<SavedThread>.Filter.Gte(x => x.LastPush, DateTime.Now - timeSpan);
            var sort = Builders<SavedThread>.Sort.Descending(x => x.LastPush);
            var result =
                await _threads.FindAsync(gte, new FindOptions<SavedThread> {Sort = sort});
            return await result.ToListAsync();
        }

        public async Task<List<Comment>> GetCommentsForThreadAsync(string threadId, DateTime from)
        {
            var source = DateTime.Now - from <= TtlTimeSpan ? _savedCommentsTtl : _savedCommentsAll;
            var filterId =
                Builders<Comment>.Filter.Eq(x => x.ThreadBody.ThreadId, threadId);
            var filterTime =
                Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, from);
            var filterUnion = Builders<Comment>.Filter.And(filterTime, filterId);
            var result = await source.FindAsync(filterUnion);
            return await result.ToListAsync();
        }

        public async Task<List<Comment>> GetLastCommentsForUserAsync(string userId)
        {
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            return (await _savedCommentsTtl.FindAsync(x => x.CommentBody.Author.UserId == userId,
                new FindOptions<Comment> {Sort = sort})).ToList();
        }

        public async Task<IAsyncCursor<Comment>> GetLastCommentsForUserCursoredAsync(string userId)
        {
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            return await _savedCommentsTtl.FindAsync(x => x.CommentBody.Author.UserId == userId,
                new FindOptions<Comment> {Sort = sort});
        }

        public async Task<List<ExtendedUserData>> SearchUsersAsync(string keyword, bool ignoreHistoricNames = false,
            int limit = 100)
        {
            var query = ignoreHistoricNames
                ? Builders<ExtendedUserData>
                    .Filter.Or(
                        Builders<ExtendedUserData>.Filter.Regex(x => x.LastKnownNames.DisplayName,
                            new BsonRegularExpression($"/{keyword}/i")),
                        Builders<ExtendedUserData>.Filter.Regex(x => x.LastKnownNames.UserName,
                            new BsonRegularExpression($"/{keyword}/i"))
                    )
                : Builders<ExtendedUserData>
                    .Filter.Regex(x => x.Keywords, new BsonRegularExpression($"/{keyword}/i"));
            return await _usersBase.Find(query).Limit(limit).ToListAsync();
        }

        public async Task<ExtendedUserData> GetUserAsync(string userId)
        {
            var query = Builders<ExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            return await _usersBase.Find(query).SingleOrDefaultAsync();
        }


        public async Task<IEnumerable<UserForumAcivity>> BulkFetchUserForumActivitiesAsync(IEnumerable<string> userIds)
        {
            var query = Builders<UserForumAcivity>.Filter.In(x => x.UserId, userIds);
            return await _usersForumActivity.Find(query).ToListAsync();
        }

        public async Task<List<Comment>> QueryAllCommentsAsync(TimeSpan timeSpan)
        {
            var query = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now - timeSpan);
            return (await _savedCommentsAll.FindAsync(query)).ToEnumerable().OrderByDescending(x => x.CommentBody.Time)
                .ToList();
        }

        public Task<IAsyncCursor<ExtendedUserData>> GetAllUsersAsync()
        {
            return _usersBase.Find(x => true).ToCursorAsync();
        }

        public IEnumerable<Comment> GetAllComments(TimeSpan timeSpan)
        {
            var filter = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now.Subtract(timeSpan));
            return _savedCommentsTtl.Find(filter).ToEnumerable();
        }

        public IEnumerable<WatchRule> GetWatchRules()
        {
            return _watchRules.Find(x => true).ToEnumerable().OrderBy(x => x.Name);
        }

        private async Task<IAsyncCursor<Comment>> GetCommentSearchCursor(CommentsDataSource dataSource,
            SearchCriteria searchCriteria,
            List<string> userIds,
            DateTime? from = null,
            DateTime? to = null,
            int limit = 100,
            int offset = 0, int batchSize = 0)
        {
            FilterDefinition<Comment> filter;
            var simpleFilter =
                Builders<Comment>.Filter.Regex(y => y.CommentBody.Message.Raw, $"/{searchCriteria.Raw}/is");
            if (searchCriteria.IsSimple)
            {
                filter = simpleFilter;
            }
            else
            {
                var userFilter = Builders<Comment>.Filter.Or(
                    Builders<Comment>.Filter.Regex(y => y.CommentBody.Author.DisplayName,
                        $"/{searchCriteria.UserName}/is"),
                    Builders<Comment>.Filter.Regex(y => y.CommentBody.Author.UserName,
                        $"/{searchCriteria.UserName}/is")
                );

                if (searchCriteria.AllComments)
                    filter = userFilter;
                else
                    filter = Builders<Comment>.Filter.And(
                        Builders<Comment>.Filter.Regex(y => y.CommentBody.Message.Raw, $"/{searchCriteria.Keyword}/is"),
                        userFilter
                    );
            }

            if (from != null && to != null)
            {
                var toRoundUp = to.Value.AddDays(1);
                filter = Builders<Comment>.Filter.And(filter,
                    Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, from),
                    Builders<Comment>.Filter.Lte(x => x.CommentBody.Time, toRoundUp));
            }

            if (userIds.Count > 0)
            {
                filter = Builders<Comment>.Filter.And(filter,
                    Builders<Comment>.Filter.In(x => x.CommentBody.Author.UserId, userIds));
            }

            var sourceCollection = dataSource switch
            {
                CommentsDataSource.TTL => _savedCommentsTtl,
                CommentsDataSource.PERMANENT => _savedCommentsAll,
                _ => _savedCommentsBase
            };
            var findOptions = new FindOptions<Comment>();
            if (limit != 0) findOptions.Limit = limit;
            if (offset != 0) findOptions.Skip = offset;
            if (batchSize != 0) findOptions.BatchSize = batchSize;
            findOptions.Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            return await sourceCollection.FindAsync(filter,
                findOptions);
        }

        private async Task<List<ExtendedUserData>> GetWatchedUsersAsync()
        {
            var query = Builders<ExtendedUserData>.Filter.And(
                Builders<ExtendedUserData>.Filter.Ne(x => x.Status, EntityStatus.DELETED),
                Builders<ExtendedUserData>.Filter.Eq(x => x.Watched, true)
            );
            return (await _usersBase.FindAsync(query)).ToList();
        }


        public async Task<IEnumerable<FullExtendedUserData>> GetAllUsersRelatedTo(string userId)
        {
            var user = FindUser(userId);
            if (user == null) return new List<FullExtendedUserData>();

            if (!string.IsNullOrEmpty(user.Label))
            {
                var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.Label, user.Label);
                return await _users.Find(filter).ToListAsync();
            }

            return new List<FullExtendedUserData> {user};
        }

        public async Task<Comment> GetCommentAsync(string commentId)
        {
            return await _savedCommentsAll.Find(x => x.CommentBody.DisqusId == commentId).SingleOrDefaultAsync();
        }

        public async Task AppendVoteAsync(DisqusVote vote)
        {
            var filter = Builders<SavedVote>.Filter.And(
                Builders<SavedVote>.Filter.Eq(v => v.CommentDisqusId, vote.CommentId),
                Builders<SavedVote>.Filter.Eq(v => v.UserDisqusId, vote.RecipientUserId));
            UpdateDefinition<SavedVote> update;
            if (vote.Vote != 0)
            {
                update = Builders<SavedVote>.Update
                    .Set($"v.{vote.VoterUserId}", new SavedVoteEntry {Vote = vote.Vote, Time = DateTime.Now});
            }
            else
            {
                update = Builders<SavedVote>.Update
                    .Unset($"v.{vote.VoterUserId}");
            }

            await _votes.UpdateOneAsync(filter, update, new UpdateOptions {IsUpsert = true});
        }

        public async Task<SavedVote> GetVoteStatisticsForCommentAsync(string commendDisqusId)
        {
            return await _votes.Find(v => v.CommentDisqusId == commendDisqusId).SingleOrDefaultAsync();
        }

        public async Task<SpectPreference> GetPreferenceAsync(SpectPreference.PreferenceType preferenceType)
        {
            return await _preferences.Find(p => p.Key == preferenceType).SingleOrDefaultAsync();
        }

        public SpectPreference GetPreference(SpectPreference.PreferenceType preferenceType)
        {
            return _preferences.Find(p => p.Key == preferenceType).SingleOrDefault();
        }

        public async Task SavePreferenceAsync(SpectPreference.PreferenceType preferenceType, string value)
        {
            var filter = Builders<SpectPreference>.Filter.Eq(p => p.Key, preferenceType);
            var update = Builders<SpectPreference>.Update.Set(p => p.Key, preferenceType).Set(p => p.Value, value);
            await _preferences.UpdateOneAsync(filter, update, new UpdateOptions {IsUpsert = true});
        }

        public async Task<List<SpectPreference>> GetAllPreferencesAsync()
        {
            return await _preferences.Find(x => true).SortBy(x => x.Key).ToListAsync();
        }
    }
}