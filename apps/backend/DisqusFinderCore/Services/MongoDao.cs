using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Threading.Tasks;
using DisqusFinderCore.Constants;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Enums;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using MongoDB.Bson;
using MongoDB.Driver;

namespace DisqusFinderCore.Services
{
    public class MongoDao : IMongoDao
    {
        private readonly IMongoCollection<FirebaseRegistration> _firebaseRegistrations;
        private readonly IMongoCollection<StatisticsEntry> _statistics;
        private readonly IMongoCollection<StatisticsEntry> _statisticsTtl;
        private readonly IMongoCollection<Comment> _regorings;
        private readonly IMongoCollection<CommentWithMatch> _savedComments;
        private readonly IMongoCollection<Comment> _savedCommentsBase;
        private readonly IMongoCollection<Comment> _savedCommentsTtl;
        private readonly IMongoCollection<Comment> _savedCommentsAll;
        private readonly IMongoCollection<Media> _savedMediaComments;
        private readonly IMongoCollection<CommentWithPaste> _similarities;
        private readonly IMongoCollection<FullExtendedUserData> _users;
        private readonly IMongoCollection<UserForumAcivity> _usersForumActivity;
        private readonly IMongoCollection<ExtendedUserData> _usersBase;
        private readonly IMongoCollection<WatchRule> _watchRules;
        private readonly IMongoCollection<WatchedForum> _watchedForums;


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
            _savedMediaComments = database.GetCollection<Media>("saved-media-comments");
            _watchedForums = database.GetCollection<WatchedForum>("watched-forums");
        }

        public IEnumerable<Comment> GetLatestRegorings(TimeSpan timeSpan, string forumId = null, int limit = 100,
            int offset = 0)
        {
            var dateLimit = DateTime.Now.Subtract(timeSpan);
            var query = forumId == null
                ? _regorings.Find(x => x.CommentBody.Time > dateLimit)
                : _regorings.Find(x => x.ForumId == forumId && x.CommentBody.Time > dateLimit);
            if (limit != 0) query = query.Limit(limit);

            if (offset != 0) query = query.Skip(offset);

            return query.SortByDescending(x => x.CommentBody.Time).ToEnumerable();
        }

        private async Task<IAsyncCursor<Comment>> GetCommentSearchCursor(CommentsDataSource dataSource,
            SearchCriteria searchCriteria,
            DateTime? from = null,
            DateTime? to = null,
            int limit = 100,
            int offset = 0, int batchSize = 0)
        {
            FilterDefinition<Comment> filter;
            FilterDefinition<Comment> simpleFilter =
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
                {
                    filter = userFilter;
                }
                else
                {
                    filter = Builders<Comment>.Filter.And(
                        Builders<Comment>.Filter.Regex(y => y.CommentBody.Message.Raw, $"/{searchCriteria.Keyword}/is"),
                        userFilter
                    );
                }
            }

            if (from != null && to != null)
            {
                var toRoundUp = to.Value.AddDays(1);
                filter = Builders<Comment>.Filter.And(filter,
                    Builders<Comment>.Filter.Gte(x => x.CommentBody.Time, from),
                    Builders<Comment>.Filter.Lte(x => x.CommentBody.Time, toRoundUp));
            }

            IMongoCollection<Comment> sourceCollection;
            switch (dataSource)
            {
                case CommentsDataSource.TTL:
                    sourceCollection = _savedCommentsTtl;
                    break;
                case CommentsDataSource.PERMANENT:
                    sourceCollection = _savedCommentsAll;
                    break;
                default:
                    sourceCollection = _savedCommentsBase;
                    break;
            }

            var findOptions = new FindOptions<Comment>();
            if (limit != 0) findOptions.Limit = limit;
            if (offset != 0) findOptions.Skip = offset;
            if (batchSize != 0) findOptions.BatchSize = batchSize;
            findOptions.Sort = Builders<Comment>.Sort.Descending(x => x.CommentBody.Time);
            return await sourceCollection.FindAsync(filter,
                findOptions);
        }

        public async Task<IEnumerable<Comment>> SearchCommentsIn(
            CommentsDataSource dataSource,
            SearchCriteria searchCriteria,
            DateTime? from = null,
            DateTime? to = null,
            int limit = 100,
            int offset = 0)
        {
            var cursor = await GetCommentSearchCursor(dataSource, searchCriteria, from, to,
                limit, offset);
            var list = await cursor.ToListAsync();
            if (dataSource == CommentsDataSource.SELECTIVE_PERMANENT)
            {
                return list.GroupBy(x => x.CommentBody.DisqusId).Select(x => x.First()).ToList();
            }

            return list;
        }

        public async Task<IAsyncCursor<Comment>> SearchCommentsInCursored(
            CommentsDataSource dataSource,
            SearchCriteria searchCriteria,
            DateTime? from = null,
            DateTime? to = null,
            int limit = 100,
            int offset = 0,
            int batchSize = 0)
        {
            return await GetCommentSearchCursor(dataSource, searchCriteria, from, to,
                limit, offset, batchSize);
        }

        public IEnumerable<Comment> GetAllComments()
        {
            return _savedCommentsTtl.Find(x => true).ToEnumerable();
        }

        public IEnumerable<Comment> GetAllComments(TimeSpan timeSpan)
        {
            var filter = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now.Subtract(timeSpan));
            return _savedCommentsTtl.Find(filter).ToEnumerable();
        }

        public Comment GetCommentsByThreadId(string threadId)
        {
            return _savedCommentsTtl.Find(x => x.ThreadBody.ThreadId == threadId).SingleOrDefault() ??
                   _regorings.Find(x => x.ThreadBody.ThreadId == threadId).SingleOrDefault() ??
                   _savedComments.Find(x => x.ThreadBody.ThreadId == threadId).SingleOrDefault();
        }

        public async Task<IEnumerable<Comment>> GetCommentsFromWatchedUserCursor(string userId, int limit = 100,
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

        public async Task<IAsyncCursor<CommentWithMatch>> GetAllCommentsFromWatchedUser(string userId)
        {
            var allUserIds = (await GetAllUsersRelatedTo(userId)).Select(x => x.UserId).ToHashSet();
            var filter = Builders<CommentWithMatch>.Filter
                .And(
                    Builders<CommentWithMatch>.Filter.Eq(x => x.MatchInformation.MatchType, MatchType.USER),
                    Builders<CommentWithMatch>.Filter.In(x => x.CommentBody.Author.UserId, allUserIds)
                );

            return _savedComments.Find(filter).SortByDescending(x => x.CommentBody.Time).ToCursor();
        }

        public async Task<IAsyncCursor<Comment>> GetAllCommentsFromWatchedUserAll(string userId)
        {
            var allUserIds = (await GetAllUsersRelatedTo(userId)).Select(x => x.UserId).ToHashSet();
            var filter = Builders<CommentWithMatch>.Filter.In(x => x.CommentBody.Author.UserId, allUserIds);
            return _savedComments.Find(filter).SortByDescending(x => x.CommentBody.Time).ToCursor();
        }

        public IAsyncCursor<Comment> GetAllCommentsMatches(IEnumerable<string> keywords, bool containsAll = false)
        {
            var filterDefinitions = keywords.Select(x =>
                Builders<Comment>.Filter.Regex(y => y.CommentBody.Message.Raw, $"/{x}/is"));
            var filter = containsAll
                ? Builders<Comment>.Filter.And(filterDefinitions)
                : Builders<Comment>.Filter.Or(filterDefinitions);
            return _savedCommentsAll
                .Find(filter).SortByDescending(x => x.CommentBody.Time).ToCursor();
        }


        public IEnumerable<Comment> GetRegoringsByUser(string userId)
        {
            return _regorings.Find(x => x.CommentBody.Author.UserId == userId).ToEnumerable()
                .OrderByDescending(x => x.CommentBody.Time);
        }

        public async Task<IEnumerable<CommentWithPastes>> GetPastes(int limit = 100)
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

        public IEnumerable<Comment> GetOwnComments()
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
                            },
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
            return _savedComments.Aggregate<Comment>(aggregationPipeline).ToEnumerable();
        }

        public WatchRuleAndStat GetForumStatistics(TimeSpan timeSpan,
            StatisticsType forumStatType = StatisticsType.OVERALL, string slug = "")
        {
            var oldestPossible = DateTime.Now.Subtract(timeSpan);
            if (forumStatType == StatisticsType.OVERALL)
                return new WatchRuleAndStat(null,
                    _statisticsTtl.Find(x => x.StatType == StatisticsType.OVERALL && x.Time > oldestPossible)
                        .ToEnumerable().OrderBy(x => x.Time));

            var watchRule = _watchRules.Find(x => x.Slug == slug).SingleOrDefault();
            if (watchRule == null) throw new Exception("Watch rule not found!");

            return new WatchRuleAndStat(watchRule, _statisticsTtl
                .Find(x => x.StatType == StatisticsType.WATCH_RULE && x.WatchRuleId == watchRule.Id &&
                           x.Time > oldestPossible).ToEnumerable().OrderBy(x => x.Time));
        }

        public async Task<List<Media>> GetSavedMedia(TimeSpan timeSpan, int limit = 0, int offset = 0)
        {
            var earliestDate = DateTime.Now.Subtract(timeSpan);
            var sort = Builders<Media>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<Media>().AddLimitAndOffset(limit, offset);
            findOptions.Sort = sort;
            return (await _savedMediaComments.FindAsync(x => x.LastTime >= earliestDate, findOptions)).ToList();
        }

        public async Task<IAsyncCursor<Media>> GetSavedMediaCursored(TimeSpan timeSpan, int limit = 0, int offset = 0)
        {
            var earliestDate = DateTime.Now.Subtract(timeSpan);
            var sort = Builders<Media>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<Media>().AddLimitAndOffset(limit, offset);
            findOptions.Sort = sort;
            findOptions.BatchSize = 5;
            return await _savedMediaComments.FindAsync(x => x.LastTime >= earliestDate, findOptions);
        }

        public async Task<List<Media>> GetSavedMediaByUserId(string userId, int limit = 0, int offset = 0)
        {
            var filter =
                Builders<Media>.Filter.ElemMatch(x => x.Comments, y => y.CommentBody.Author.UserId == userId);
            var sort = Builders<Media>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<Media>().AddLimitAndOffset(limit, offset);
            findOptions.Sort = sort;
            return (await _savedMediaComments.FindAsync(filter, findOptions)).ToList();
        }

        public async Task<IAsyncCursor<Media>> GetSavedMediaByUserIdCursored(string userId, int limit = 0,
            int offset = 0)
        {
            var filter =
                Builders<Media>.Filter.ElemMatch(x => x.Comments, y => y.CommentBody.Author.UserId == userId);
            var sort = Builders<Media>.Sort.Descending(x => x.LastTime);
            var findOptions = new FindOptions<Media>().AddLimitAndOffset(limit, offset);
            findOptions.Sort = sort;
            findOptions.BatchSize = 5;
            return (await _savedMediaComments.FindAsync(filter, findOptions));
        }

        public async Task<Media> GetSavedMediaById(string name)
        {
            return await _savedMediaComments.Find(x => x.Name == name).SingleOrDefaultAsync();
        }

        public IEnumerable<WatchRule> GetWatchRules()
        {
            return _watchRules.Find(x => true).ToEnumerable().OrderBy(x => x.Name);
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

        public void SaveCommentToRegorings(Comment comment)
        {
            try
            {
                _regorings.InsertOne(comment);
            }
            catch (Exception e)
            {
                // ignored
            }
        }


        public void SaveComment(Comment comment)
        {
            try
            {
                _savedCommentsTtl.InsertOne(comment);
                _savedCommentsAll.InsertOne(comment);
            }
            catch (Exception e)
            {
                // ignored
            }
        }

        public void SaveMatchedComment(CommentWithMatch commentWithMatch)
        {
            try
            {
                _savedComments.InsertOne(commentWithMatch);
            }
            catch (Exception e)
            {
                // ignored
            }
        }

        public void SaveCommentWithSimilarity(CommentWithPaste commentWithPaste)
        {
            try
            {
                _similarities.InsertOne(commentWithPaste);
            }
            catch (Exception e)
            {
                // ignored
            }
        }

        public void EnrichStatsWithEmtyEntries()
        {
            var watchRules = GetWatchRules().ToList();
            watchRules.Add(null);
            var forums = GetAllWatchedForums().ToList();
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

        public void PushForumStat(StatisticsEntry statisticsEntry)
        {
            var filterDefinitions = new List<FilterDefinition<StatisticsEntry>>();
            filterDefinitions.Add(new FilterDefinitionBuilder<StatisticsEntry>().Eq(x => x.Time, statisticsEntry.Time));
            filterDefinitions.Add(
                new FilterDefinitionBuilder<StatisticsEntry>().Eq(x => x.StatType, statisticsEntry.StatType));
            filterDefinitions.Add(
                new FilterDefinitionBuilder<StatisticsEntry>().Eq(x => x.WatchRuleId, statisticsEntry.WatchRuleId));

            var allFilterDefs = new FilterDefinitionBuilder<StatisticsEntry>().And(filterDefinitions);

            var updateDefinitions = new List<UpdateDefinition<StatisticsEntry>>();
            foreach (KeyValuePair<string, int> entry in statisticsEntry.Entries)
            {
                var ud = new UpdateDefinitionBuilder<StatisticsEntry>().Inc($"entries.{entry.Key}", entry.Value);
                updateDefinitions.Add(ud);
            }

            var allUpdateDefs = new UpdateDefinitionBuilder<StatisticsEntry>().Combine(updateDefinitions);
            _statistics.UpdateOne(allFilterDefs, allUpdateDefs, new UpdateOptions {IsUpsert = true});
            _statisticsTtl.UpdateOne(allFilterDefs, allUpdateDefs, new UpdateOptions {IsUpsert = true});
        }

        public void AddSavedMedia(Media media, Comment comment)
        {
            var newSavedComment = comment.Clone();
            newSavedComment.Id = ObjectId.Empty;
            var filter = Builders<Media>.Filter.Eq(s => s.Name, media.Name);
            var update = Builders<Media>.Update
                .AddToSet(p => p.Comments, newSavedComment)
                .Set(x => x.LastTime, media.LastTime)
                .Set(x => x.IsAnimated, media.IsAnimated)
                .Set(x => x.Author, media.Author)
                .Set(x => x.Extension, media.Extension)
                .Set(x => x.Name, media.Name)
                .Set(x => x.Extension, media.Extension)
                .Set(x => x.MediaInfo, media.MediaInfo)
                .Set(x => x.LastForum, media.LastForum)
                .Set(x => x.Size, media.Size);
            _savedMediaComments.UpdateOne(filter, update, new UpdateOptions {IsUpsert = true});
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
                            },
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
                                            {"comment", "$comment"},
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
                            {"lastComment", -1},
                        }
                    }
                },
            };
            return _savedCommentsTtl.Aggregate<RecentActiveEntry>(aggregationPipeline).ToEnumerable();
        }

        public IEnumerable<WatchedForum> GetAllWatchedForums()
        {
            return _watchedForums.Find(x => true).ToEnumerable();
        }

        public WatchedForum GetWatchedForum(string disqusId)
        {
            return _watchedForums.Find(x => x.DisqusID == disqusId).FirstOrDefault();
        }

        public void AddOrModifyWatchedForum(WatchedForum watchedForum)
        {
            var filter = Builders<WatchedForum>.Filter.Eq(x => x.DisqusID, watchedForum.DisqusID);
            _watchedForums.ReplaceOne(filter, watchedForum, new UpdateOptions {IsUpsert = true});
        }

        public void DeleteWatchedForum(string disqusId)
        {
            _watchedForums.DeleteOne(x => x.DisqusID == disqusId);
        }


        public async Task<IEnumerable<Comment>> GetUserCommentsForHour(IEnumerable<string> userIds, DateTime dateTime,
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
            if (forumId != null)
            {
                filters.Add(Builders<CommentWithMatch>.Filter.Eq(x => x.ForumId, forumId));
            }

            var query = Builders<CommentWithMatch>.Filter.And(filters);
            var sort = Builders<CommentWithMatch>.Sort.Descending(
                x => x.CommentBody.Time
            );
            return _savedComments.Find(query).Sort(sort).ToEnumerable();
        }

        public async Task<IEnumerable<Comment>> GetUserCommentsForHourFromAllComments(IEnumerable<string> userIds,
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
            if (forumId != null)
            {
                filters.Add(Builders<Comment>.Filter.Eq(x => x.ForumId, forumId));
            }

            var query = Builders<Comment>.Filter.And(filters);
            var sort = Builders<Comment>.Sort.Descending(
                x => x.CommentBody.Time
            );
            return _savedCommentsAll.Find(query).Sort(sort).ToEnumerable();
        }

        public async Task<List<FullExtendedUserData>> GetOutdatedUsers()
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

        public async Task<bool> IsUserSaved(string userId)
        {
            var query = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            return await _users.Find(query).AnyAsync();
        }

        public async Task UpdateUserStatistics(Comment comment)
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

        public async Task UpsertUser(string userId, DisqusUser disqusUser, EntityStatus status)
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

        public async Task<FullExtendedUserData> WatchUser(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Watched, true);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> UnwatchUser(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Watched, false);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> BlockUser(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Blocked, true);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> UnblockUser(string userId)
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

        public async Task<FullExtendedUserData> AddLabelToUser(string userId, string label)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.Label, label.ToLowerInvariant());
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> AddCustomNameToUser(string userId, string customName)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Set(x => x.CustomName, customName);
            await _users.UpdateOneAsync(filter, query, new UpdateOptions {IsUpsert = false});
            return _users.Find(filter).SingleOrDefault();
        }

        public async Task<FullExtendedUserData> RemoveCustomNameFromUser(string userId)
        {
            var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            var query = Builders<FullExtendedUserData>.Update
                .Unset(x => x.CustomName);
            await _users.UpdateOneAsync(filter, query);
            return await _users.Find(filter).SingleOrDefaultAsync();
        }

        public async Task<FullExtendedUserData> RemoveLabelFromUser(string userId)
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

        private async Task<List<ExtendedUserData>> GetWatchedUsersAsync()
        {
            var query = Builders<ExtendedUserData>.Filter.And(
                Builders<ExtendedUserData>.Filter.Ne(x => x.Status, EntityStatus.DELETED),
                Builders<ExtendedUserData>.Filter.Eq(x => x.Watched, true)
            );
            return (await _usersBase.FindAsync(query)).ToList();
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

            foreach (var watchedUser in watchedUsers)
            {
                allWatchedProfiles.Add(watchedUser.UserId);
            }

            foreach (var labelledUser in labelledUsers)
            {
                allWatchedProfiles.Add(labelledUser.UserId);
            }

            return allWatchedProfiles;
        }

        public SortedSet<string> GetWatchedUserIdsIncludeLabelled()
        {
            var watchedUsers = GetWatchedUsers();
            var labels = watchedUsers.Where(x => !string.IsNullOrEmpty(x.Label)).Select(x => x.Label);
            var labelledQuery = Builders<ExtendedUserData>.Filter.And(
                Builders<ExtendedUserData>.Filter.Eq(x => x.Status, EntityStatus.ALIVE),
                Builders<ExtendedUserData>.Filter.In(x => x.Label, labels)
            );
            var labelledUsers = _usersBase.Find(labelledQuery).ToEnumerable();
            var allWatchedProfiles = new SortedSet<string>();

            foreach (var watchedUser in watchedUsers)
            {
                allWatchedProfiles.Add(watchedUser.UserId);
            }

            foreach (var labelledUser in labelledUsers)
            {
                allWatchedProfiles.Add(labelledUser.UserId);
            }

            return allWatchedProfiles;
        }


        public async Task<IEnumerable<FullExtendedUserData>> GetAllUsersRelatedTo(string userId)
        {
            var user = FindUser(userId);
            if (user == null)
            {
                return new List<FullExtendedUserData>();
            }

            if (!string.IsNullOrEmpty(user.Label))
            {
                var filter = Builders<FullExtendedUserData>.Filter.Eq(x => x.Label, user.Label);
                return await _users.Find(filter).ToListAsync();
            }

            return new List<FullExtendedUserData> {user};
        }

        public async Task<IEnumerable<ExtendedUserData>> BulkFindUsers(IEnumerable<string> userIds)
        {
            var query = Builders<ExtendedUserData>.Filter.In(x => x.UserId, userIds);
            return await _usersBase.Find(query).ToListAsync();
        }

        public async Task<IAsyncCursor<ExtendedUserData>> BulkFindUsersCursored(IEnumerable<string> userIds)
        {
            var query = Builders<ExtendedUserData>.Filter.In(x => x.UserId, userIds);
            return await _usersBase.FindAsync(query, new FindOptions<ExtendedUserData> {BatchSize = 1});
        }

        public async Task<IEnumerable<FullExtendedUserData>> GetUsersUnderLabel(string label)
        {
            var query = Builders<FullExtendedUserData>.Filter.Eq(x => x.Label, label);
            return await _users.Find(query).ToListAsync();
        }

        public async Task PopulateKeywords()
        {
            var filter = new BsonDocument();
            var options = new FindOptions
            {
                BatchSize = 10,
                NoCursorTimeout = true
            };
            var cursor = await _users.Find(filter, options).ToCursorAsync();

            while (cursor.MoveNext())
            {
                foreach (var userMongo in cursor.Current)
                {
                    var user = ExtendedUser.FromMongoObject(userMongo, includeForumActivity: true);
                    var values = new HashSet<string>();
                    foreach (var keyValuePair in user.ActivityByForum.ToList())
                    {
                        foreach (var userActivityByForum in keyValuePair.Value)
                        {
                            values.Add(userActivityByForum.DisplayName);
                            values.Add(userActivityByForum.UserName);
                        }
                    }

                    var sq = Builders<FullExtendedUserData>.Filter.Eq(x => x.UserId, user.UserId);
                    var uq = Builders<FullExtendedUserData>.Update.AddToSetEach(x => x.Keywords, values);
                    await _users.UpdateOneAsync(sq, uq);
                }
            }
        }

        public async Task<List<ExtendedUserData>> SearchUsers(string keyword, bool ignoreHistoricNames = false,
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

        public async Task<ExtendedUserData> GetUser(string userId)
        {
            var query = Builders<ExtendedUserData>.Filter.Eq(x => x.UserId, userId);
            return await _usersBase.Find(query).SingleOrDefaultAsync();
        }


        public async Task<IEnumerable<UserForumAcivity>> BulkFetchUserForumActivities(IEnumerable<string> userIds)
        {
            var query = Builders<UserForumAcivity>.Filter.In(x => x.UserId, userIds);
            return await _usersForumActivity.Find(query).ToListAsync();
        }

        public async Task<List<Comment>> QueryAllComments(TimeSpan timeSpan)
        {
            var query = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now - timeSpan);
            return (await _savedCommentsAll.FindAsync(query)).ToEnumerable().OrderByDescending(x => x.CommentBody.Time)
                .ToList();
        }

        public async Task<IAsyncCursor<Comment>> QueryAllCommentsCursored(TimeSpan timeSpan)
        {
            var query = Builders<Comment>.Filter.Gt(x => x.CommentBody.Time, DateTime.Now - timeSpan);
            return await _savedCommentsAll.FindAsync(query, new FindOptions<Comment> {BatchSize = 1});
        }

        public Task<IAsyncCursor<ExtendedUserData>> GetAllUsers()
        {
            return _usersBase.Find(x => true).ToCursorAsync();
        }
    }
}