using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Enums;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Entities.RestRequests;
using DisqusFinderCore.Enums;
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
        private readonly IMongoCollection<SpectPreference> _preferences;
        private readonly IMongoCollection<DisqusCredential> _robots;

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
            _preferences = database.GetCollection<SpectPreference>("preferences");
            _robots = database.GetCollection<DisqusCredential>("robots");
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

        public async Task<IAsyncCursor<Comment>> SearchCommentsCursored(
            CancellationToken cancellationToken,
            CommentsDataSource commentsDataSource,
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
            var dataSource = commentsDataSource == CommentsDataSource.TTL ? _savedCommentsTtl : _savedCommentsAll;
            return await dataSource.FindAsync(filter, findOptions, cancellationToken);
        }

        public Task<IAsyncCursor<Comment>> GetAllCommentsCursoredAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan)
        {
            var filter = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now.Subtract(timeSpan));
            var findOptions = new FindOptions<Comment> {BatchSize = 5};
            return _savedCommentsTtl.FindAsync(filter, findOptions, cancellationToken);
        }

        public IAsyncCursor<Comment> GetAllCommentsMatchesAsync(ISet<string> keywords, bool containsAll = false)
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

        public async Task<IEnumerable<CommentWithPastes>> GetPastesAsync(CancellationToken cancellationToken,
            int limit = 100)
        {
            var groups = _similarities.Find(x => true).SortByDescending(x => x.CommentBody.Time).Limit(limit)
                .ToEnumerable().GroupBy(x => x.SimilarTo).ToList();
            // This is a temporary workaround
            var originalCommentsQuery = Builders<Comment>.Filter.In(x => x.Id, groups.Select(x => x.Key));
            var originalCommentsQueryOtherSource =
                Builders<CommentWithMatch>.Filter.In(x => x.Id, groups.Select(x => x.Key));

            var originalCommentOptions = new FindOptions<Comment>();
            originalCommentOptions.Limit = limit;

            var originalCommentsRes =
                await _savedCommentsAll.FindAsync(originalCommentsQuery, originalCommentOptions, cancellationToken);
            var originalComments = await originalCommentsRes.ToListAsync(cancellationToken);

            var originalCommentsFromOtherSourceSettings = new FindOptions<CommentWithMatch> {Limit = groups.Count};

            var originalCommentsFromOtherSourceRes = await _savedComments.FindAsync(originalCommentsQueryOtherSource,
                originalCommentsFromOtherSourceSettings, cancellationToken);

            var originalCommentsFromOtherSource =
                await originalCommentsFromOtherSourceRes.ToListAsync(cancellationToken);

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

        public async Task<List<StatisticsEntry>> GetForumStatisticsAsyncV2(CancellationToken cancellationToken,
            TimeSpan timeSpan, string slug = "")
        {
            var oldestPossible = DateTime.Now.Subtract(timeSpan);
            var options = new FindOptions<StatisticsEntry>
                {Sort = Builders<StatisticsEntry>.Sort.Ascending(x => x.Time)};
            if (slug == "")
            {
                var filter = Builders<StatisticsEntry>.Filter.And(
                    Builders<StatisticsEntry>.Filter.Eq(x => x.StatType, StatisticsType.OVERALL),
                    Builders<StatisticsEntry>.Filter.Gte(x => x.Time, oldestPossible)
                );
                var results = await _statisticsTtl.FindAsync(filter, options, cancellationToken);
                return await results.ToListAsync(cancellationToken);
            }
            else
            {
                var watchRule =
                    await (await _watchRules.FindAsync(x => x.Slug == slug, cancellationToken: cancellationToken))
                        .SingleOrDefaultAsync(cancellationToken);
                if (watchRule == null) throw new Exception("Watch rule not found!");
                var filter = Builders<StatisticsEntry>.Filter.And(
                    Builders<StatisticsEntry>.Filter.Eq(x => x.StatType, StatisticsType.WATCH_RULE),
                    Builders<StatisticsEntry>.Filter.Eq(x => x.WatchRuleId, watchRule.Id),
                    Builders<StatisticsEntry>.Filter.Gte(x => x.Time, oldestPossible)
                );
                var results = await _statisticsTtl.FindAsync(filter, options, cancellationToken);
                return await results.ToListAsync(cancellationToken);
            }
        }


        public async Task<List<MediaWithComments>> GetSavedMediaAsync(CancellationToken cancellationToken,
            TimeSpan timeSpan, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL", int limit = 0,
            int offset = 0)
        {
            var earliestDate = DateTime.Now.Subtract(timeSpan);
            var sort = Builders<MediaWithComments>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<MediaWithComments>().AddLimitAndOffset(limit, offset);
            var filter = Builders<MediaWithComments>.Filter
                .Gte(x => x.LastTime, earliestDate);


            filter = imageKind switch
            {
                ImageKind.STATIC => Builders<MediaWithComments>.Filter.And(filter,
                    Builders<MediaWithComments>.Filter.Eq(x => x.IsAnimated, false)),
                ImageKind.ANIMATED => Builders<MediaWithComments>.Filter.And(filter,
                    Builders<MediaWithComments>.Filter.Eq(x => x.IsAnimated, true)),
                _ => filter
            };
            findOptions.Sort = sort;
            return (await _savedMedia.FindAsync(filter, findOptions, cancellationToken))
                .ToList();
        }

        public async Task RemoveSavedMediaAsync(string name, CancellationToken cancellationToken)
        {
            await _savedMedia.DeleteOneAsync(media => media.Name == name, cancellationToken);
        }

        public async Task<List<MediaWithComments>> GetSavedMediaByUserIdAsync(CancellationToken cancellationToken,
            string userId, ImageKind imageKind = ImageKind.ALL, string forumId = "ALL", int limit = 0,
            int offset = 0)
        {
            var filter =
                Builders<MediaWithComments>.Filter.AnyEq(x => x.UsersPostedThis, userId);
            filter = imageKind switch
            {
                ImageKind.STATIC => Builders<MediaWithComments>.Filter.And(filter,
                    Builders<MediaWithComments>.Filter.Eq(x => x.IsAnimated, false)),
                ImageKind.ANIMATED => Builders<MediaWithComments>.Filter.And(filter,
                    Builders<MediaWithComments>.Filter.Eq(x => x.IsAnimated, true)),
                _ => filter
            };
            var sort = Builders<MediaWithComments>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<MediaWithComments>().AddLimitAndOffset(limit, offset);
            findOptions.Sort = sort;


            return (await _savedMedia.FindAsync(filter, findOptions, cancellationToken)).ToList();
        }

        public async Task<MediaWithComments> GetSavedMediaByIdAsync(string name)
        {
            return await _savedMedia.Find(x => x.Name == name).SingleOrDefaultAsync();
        }

        public async Task<List<CommentWithMatch>> GetCommentsForWatchRuleAsync(CancellationToken cancellationToken,
            string slug,
            TimeSpan timeSpan, int limit)
        {
            var oldestPossible = DateTime.Now.Subtract(timeSpan);
            var watchRule = _watchRules.Find(x => x.Slug == slug).SingleOrDefault();
            if (watchRule == null) throw new Exception("Watch rule not found!");

            var options = new FindOptions<CommentWithMatch>();
            var sort = Builders<CommentWithMatch>.Sort.Descending(x => x.CommentBody.Time);
            options.Sort = sort;
            options.Limit = limit;


            var res = await _savedComments.FindAsync(x => x.MatchInformation.MatchType == MatchType.WATCH_RULE &&
                                                          x.MatchInformation.MatchId == watchRule.Id &&
                                                          x.CommentBody.Time > oldestPossible, options,
                cancellationToken);
            return await res.ToListAsync(cancellationToken);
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
            return (await _firebaseRegistrations.FindAsync(x => x.RegistrationId == regId,
                cancellationToken: cancellationToken)).SingleOrDefault();
        }

        public async Task UpsertFirebaseRegistrationAsync(CancellationToken cancellationToken,
            FirebaseRegistration registration)
        {
            try
            {
                var filter =
                    Builders<FirebaseRegistration>.Filter.Eq(r => r.RegistrationId, registration.RegistrationId);
                var options = new ReplaceOptions {IsUpsert = true};
                await _firebaseRegistrations.ReplaceOneAsync(filter, options: options, replacement: registration,
                    cancellationToken: cancellationToken);
            }
            catch (Exception exception)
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
                var options = new ReplaceOptions() {IsUpsert = true};
                await _firebaseRegistrations.ReplaceOneAsync(filter, options: options, replacement: registration,
                    cancellationToken: cancellationToken);
                return new FirebaseCheckResponse {Exists = true, LastTouch = oldTime};
            }

            return new FirebaseCheckResponse {Exists = false, LastTouch = null};
        }

        public async Task RemoveFirebaseRegistrationAsync(CancellationToken cancellationToken, string regId)
        {
            await _firebaseRegistrations.DeleteOneAsync(x => x.RegistrationId == regId,
                cancellationToken);
        }


        public async Task AddOrReplaceWatchRuleAsync(CancellationToken cancellationToken, WatchRule watchRule)
        {
            var filter = Builders<WatchRule>.Filter.Eq(s => s.Name, watchRule.Name);
            var options = new ReplaceOptions {IsUpsert = true};
            await _watchRules.ReplaceOneAsync(filter, options: options, replacement: watchRule,
                cancellationToken: cancellationToken);
        }


        public async Task RemoveWatchRuleAsync(CancellationToken cancellationToken, string slug)
        {
            await _watchRules.DeleteOneAsync(x => x.Slug == slug, cancellationToken);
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

        public async Task EnrichStatsWithEmptyEntriesAsync(CancellationToken cancellationToken)
        {
            var watchRules = await GetWatchRulesAsync(cancellationToken);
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

        public async Task AddSavedMediaAsync(CancellationToken cancellationToken, MediaWithComments mediaWithComments,
            Comment comment)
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
            UpdateOptions options = new UpdateOptions {IsUpsert = true};
            await _savedMedia.UpdateOneAsync(filter, update, options, cancellationToken);
        }

        public async Task<List<Comment>> GetRecentCommentsAsync(CancellationToken cancellationToken)
        {
            var timeFilter =
                Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now - TimeSpan.FromMinutes(10));
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            var options = new FindOptions<Comment> {Sort = sort};
            var query = await _savedCommentsTtl.FindAsync(timeFilter, options, cancellationToken);
            return await query.ToListAsync(cancellationToken);
        }


        public async Task<List<WatchedForum>> GetAllWatchedForumsAsync()
        {
            var res = await _watchedForums.FindAsync(x => true);
            return await res.ToListAsync();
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
            await _watchedForums.ReplaceOneAsync(filter, watchedForum, new ReplaceOptions {IsUpsert = true});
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
            return list.Select(i => (Comment) i).ToList();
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
            var res = await _savedCommentsAll.FindAsync(query, options, cancellationToken);
            return await res.ToListAsync(cancellationToken);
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

        public async Task<IAsyncCursor<FullExtendedUserData>> GetOutdatedUsersCursoredAsync()
        {
            var query = Builders<FullExtendedUserData>.Filter.And(
                Builders<FullExtendedUserData>.Filter.Ne(x => x.Status, EntityStatus.DELETED),
                Builders<FullExtendedUserData>.Filter.Or(
                    Builders<FullExtendedUserData>.Filter.Exists(x => x.Updated, false),
                    Builders<FullExtendedUserData>.Filter.Lte(x => x.Updated, DateTime.Now.AddDays(-1))
                )
            );
            var options = new FindOptions<FullExtendedUserData> {BatchSize = 100};
            return await _users.FindAsync(query, options);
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

        public async Task<ExtendedUserData> FindUserAsync(string userId)
        {
            var filter = Builders<ExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            return _usersBase.Find(filter).SingleOrDefault();
        }

        public async Task<IAsyncCursor<FullExtendedUserData>> GetAllUsersCursoredAsync(
            CancellationToken cancellationToken)
        {
            return await _users.FindAsync(x => true, new FindOptions<FullExtendedUserData> {BatchSize = 100},
                cancellationToken);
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

        public async Task<IEnumerable<ExtendedUserData>> BulkFindUsersAsync(ISet<string> userIds)
        {
            var query = Builders<ExtendedUserData>.Filter.In(x => x.UserId, userIds);
            return await _usersBase.Find(query).ToListAsync();
        }

        public async Task<IAsyncCursor<ExtendedUserData>> BulkFindUsersCursoredAsync(ISet<string> userIds)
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

            while (await cursor.MoveNextAsync())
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
            savedThread.CommentCount = 1;
            await _threads.InsertOneAsync(savedThread);
        }

        public async Task UpdateThreadLastPushAsync(string threadId, DateTime lastPush)
        {
            var filter = Builders<SavedThread>.Filter.Eq(s => s.ThreadId, threadId);
            var update = Builders<SavedThread>.Update
                .Set(x => x.LastPush, lastPush)
                .Inc(x => x.CommentCount, 1);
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

        public async Task<List<SavedThread>> GetLastThreadsAsync(CancellationToken cancellationToken, TimeSpan timeSpan,
            int limit = 100)
        {
            var gte =
                Builders<SavedThread>.Filter.Gte(x => x.Created, DateTime.Now - timeSpan);
            var sort = Builders<SavedThread>.Sort.Descending(x => x.CommentCount);
            var findOptions = new FindOptions<SavedThread> {Sort = sort, Limit = limit};
            var result =
                await _threads.FindAsync(gte, findOptions, cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }

        public async Task<List<SavedThread>> GetLastThreadsTodayAsync(CancellationToken cancellationToken, int limit)
        {
            var gte =
                Builders<SavedThread>.Filter.Gte(x => x.Created, DateTime.Today);
            var sort = Builders<SavedThread>.Sort.Descending(x => x.CommentCount);
            var findOptions = new FindOptions<SavedThread> {Sort = sort, Limit = limit};
            var result =
                await _threads.FindAsync(gte, findOptions, cancellationToken);
            return await result.ToListAsync(cancellationToken);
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

        public async Task<List<Comment>> GetLastCommentsForUserAsync(CancellationToken cancellationToken, string userId,
            TimeSpan timeSpan)
        {
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            var filterForUserId = Builders<Comment>.Filter
                .Eq(x => x.CommentBody.Author.UserId, userId);
            var filterForTime = Builders<Comment>.Filter
                .Gte(x => x.CommentBody.Time, DateTime.Now - timeSpan);
            var filter = Builders<Comment>.Filter.And(filterForTime, filterForUserId);
            var result = await _savedCommentsTtl.FindAsync(filter, new FindOptions<Comment> {Sort = sort},
                cancellationToken);
            return await result.ToListAsync(cancellationToken);
        }

        public async Task<List<ExtendedUserData>> SearchUsersAsync(string keyword, CancellationToken cancellationToken,
            bool ignoreHistoricNames = false,
            int limit = 100)
        {
            FilterDefinition<ExtendedUserData> query;
            if (ignoreHistoricNames)
            {
                query = Builders<ExtendedUserData>
                    .Filter.Or(
                        Builders<ExtendedUserData>.Filter.Regex(x => x.LastKnownNames.DisplayName,
                            new BsonRegularExpression($"/{keyword}/i")),
                        Builders<ExtendedUserData>.Filter.Regex(x => x.LastKnownNames.UserName,
                            new BsonRegularExpression($"/{keyword}/i")),
                        Builders<ExtendedUserData>.Filter.Regex(x => x.CustomName,
                            new BsonRegularExpression($"/{keyword}/i"))
                    );
            }
            else
            {
                query = Builders<ExtendedUserData>
                    .Filter.Regex(x => x.Keywords, new BsonRegularExpression($"/{keyword}/i"));
            }

            SortDefinition<ExtendedUserData> sorting = Builders<ExtendedUserData>.Sort.Descending(x => x.LastSeen);
            FindOptions<ExtendedUserData> options = new FindOptions<ExtendedUserData> {Limit = limit, Sort = sorting};
            IAsyncCursor<ExtendedUserData> results = await _usersBase.FindAsync(query, options, cancellationToken);
            return await results.ToListAsync(cancellationToken);
        }

        public async Task<ExtendedUserData> GetUserAsync(string userId)
        {
            var query = Builders<ExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            return await _usersBase.Find(query).SingleOrDefaultAsync();
        }


        public async Task<IEnumerable<UserForumAcivity>> BulkFetchUserForumActivitiesAsync(ISet<string> userIds)
        {
            var query = Builders<UserForumAcivity>.Filter.In(x => x.UserId, userIds);
            return await _usersForumActivity.Find(query).ToListAsync();
        }

        public async Task<List<Comment>> QueryAllCommentsAsync(CancellationToken cancellationToken, TimeSpan timeSpan)
        {
            var query = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now - timeSpan);
            var options = new FindOptions<Comment>();
            var sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            options.Sort = sort;
            var res = await _savedCommentsAll.FindAsync(query, options, cancellationToken);
            return await res.ToListAsync(cancellationToken);
        }

        public async Task<List<WatchRule>> GetWatchRulesAsync(CancellationToken cancellationToken)
        {
            var options = new FindOptions<WatchRule>();
            var sort = Builders<WatchRule>.Sort.Ascending(x => x.Name);
            options.Sort = sort;
            var res = await _watchRules.FindAsync(x => true, options, cancellationToken);
            return await res.ToListAsync(cancellationToken);
        }


        public async Task<Comment> GetCommentAsync(string commentId)
        {
            return await _savedCommentsAll.Find(x => x.CommentBody.DisqusId == commentId).SingleOrDefaultAsync();
        }

        public async Task AppendVoteAsync(DisqusVote vote)
        {
            var commentQuery = await _savedCommentsAll
                .FindAsync(c => c.CommentBody.DisqusId == vote.CommentId);
            var comment = await commentQuery.SingleOrDefaultAsync();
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

                await _savedCommentsAll.UpdateOneAsync(commentFilter, updateVote);
                await _savedCommentsTtl.UpdateOneAsync(commentFilter, updateVote);
            }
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
                            {"comment.time", new BsonDocument {{"$gte", DateTime.Now - timeSpan}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$addFields", new BsonDocument
                        {
                            {"upvoteCnt", new BsonDocument {{"$size", "$votes.up"}}},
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
            var query = await _savedCommentsAll.AggregateAsync<Comment>(aggregationPipeline,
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
                            {"comment.time", new BsonDocument {{"$gte", DateTime.Now - timeSpan}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$group", new BsonDocument
                        {
                            {"_id", "$comment.author.userId"},
                            {"upvotes", new BsonDocument {{"$sum", new BsonDocument {{"$size", "$votes.up"}}}}},
                            {"downvotes", new BsonDocument {{"$sum", new BsonDocument {{"$size", "$votes.down"}}}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            {"upvotes", new BsonDocument {{"$gt", 0}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            {"downvotes", new BsonDocument {{"$gt", 0}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$addFields", new BsonDocument
                        {
                            {"allVotes", new BsonDocument {{"$add", new BsonArray {"$upvotes", "$downvotes"}}}},
                            {"voteRatio", new BsonDocument {{"$divide", new BsonArray {"$upvotes", "$downvotes"}}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            {"allVotes", new BsonDocument {{"$gt", 25}}}
                        }
                    }
                },
                new BsonDocument
                {
                    {
                        "$match", new BsonDocument
                        {
                            {"voteRatio", new BsonDocument {{"$lt", 1}}}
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
                await _savedCommentsAll.AggregateAsync<TrollInformation>(pipe, cancellationToken: cancellationToken);
            return await aggregation.ToListAsync(cancellationToken);
        }

        public async Task EnrichCommentWithMedia(CancellationToken cancellationToken,
            Comment comment)
        {
            var updateDefinition = Builders<Comment>.Update.Combine(
                Builders<Comment>.Update.Set(c => c.Images, comment.Images),
                Builders<Comment>.Update.Set(c => c.UnsavedMedia, comment.UnsavedMedia)
            );

            await _savedCommentsAll.FindOneAndUpdateAsync(c => c.CommentBody.DisqusId == comment.CommentBody.DisqusId,
                updateDefinition, cancellationToken: cancellationToken);

            await _savedCommentsTtl.FindOneAndUpdateAsync(c => c.CommentBody.DisqusId == comment.CommentBody.DisqusId,
                updateDefinition, cancellationToken: cancellationToken);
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

        public async Task<FullExtendedUserData> FlagbotUserAsync(CancellationToken cancellationToken, string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Flagbot, true);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false}, cancellationToken);
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> UnflagbotUserAsync(CancellationToken cancellationToken, string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Flagbot, false);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false}, cancellationToken);
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<List<FullExtendedUserData>> GetFlagbottedUsersAsync(CancellationToken cancellationToken)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.Flagbot, true);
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
                _savedCommentsAll.FindAsync(filter, new FindOptions<Comment> {Sort = sort, Limit = limit},
                    cancellationToken);
            var questionsAndAnswers = new List<QuestionAndAnswer>();
            while (await answersCursor.MoveNextAsync(cancellationToken))
                foreach (var answer in answersCursor.Current)
                {
                    var question =
                        await (await _savedCommentsAll.FindAsync(c => c.CommentBody.DisqusId == answer.ParentCommentId,
                                cancellationToken: cancellationToken)
                            ).SingleOrDefaultAsync(cancellationToken);
                    if (question != null)
                    {
                        questionsAndAnswers.Add(new QuestionAndAnswer(question, answer));
                    }
                }

            return questionsAndAnswers;
        }

        public async Task AppendLifeIndexToUser(CancellationToken cancellationToken, string userId, double lifeIndex)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.LifeIndex, lifeIndex);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false}, cancellationToken);
        }
    }
}