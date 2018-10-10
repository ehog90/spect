using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Linq;
using System.Net;
using System.Reflection.Metadata.Ecma335;
using System.Text;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using RestSharp;

namespace DisqusFinderCore.DisqusFinder
{
    public class DisqusEnricher : IDisqusEnricher
    {
        private static readonly string API_KEY = "E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F";
        private readonly RestClient _client;
        private readonly IMongoDAO _mongoDao;
        private readonly ILatestCommentCacheService _latestCommentCacheService;
        private readonly ILoggingService _loggingService;

        public DisqusEnricher(IMongoDAO mongoDao, ILatestCommentCacheService latestCommentCacheService, ILoggingService loggingService)
        {
            _mongoDao = mongoDao;
            _latestCommentCacheService = latestCommentCacheService;
            _client = new RestClient("https://disqus.com") {Encoding = Encoding.UTF8};
            _loggingService = loggingService;
        }

        public async Task<Comment> GetCommentForSave(DisqusComment disqusComment)
        {
            var savedThreadBody =
                _latestCommentCacheService.LatestThreads.FirstOrDefault(x => x.ThreadId == disqusComment.ThreadId) ??
                _mongoDao.GetCommentsByThreadId(disqusComment.ThreadId)?.ThreadBody;
            ThreadBody threadBody;
            if (savedThreadBody == null)
            {
                var postInfoFromDisqus = await GetPostInfoFromDisqus(disqusComment.ThreadId);
                threadBody = postInfoFromDisqus.Details.ToSavedThreadBody();
            }
            else
            {
                threadBody = savedThreadBody;
            }

            var commentToSave = disqusComment.ToSavedComment(threadBody);
            return commentToSave;
        }

        public async Task<WatchedEntityCommentsResult> GetLastCommentsForWatchedEntity(TimeSpan timeSpan,
            WatchedForum watchedForum)
        {
            return await Task.Run(() =>
            {
                var comments = new List<DisqusComment>();
                DisqusCursor cursor = null;
                var lastComment = DateTime.Now;
                var oldestPossible = DateTime.Now.Subtract(timeSpan);
                try
                {
                    do
                    {
                        var request = new RestRequest("/api/3.0/forums/listPosts.json", Method.GET);
                        request.AddQueryParameter("api_key", API_KEY);
                        request.AddQueryParameter("forum", watchedForum.DisqusID);
                        request.AddQueryParameter("limit", "100");
                        if (cursor != null && cursor.HasNext) request.AddQueryParameter("cursor", cursor.Next);
                        var response = _client.Execute<DisqusPostResponse>(request);
                        if (response.IsSuccessful)
                        {
                            var responseData = response.Data;
                            foreach (var comment in responseData.Comments)
                            {
                                lastComment = comment.Created.ToLocalTime();
                                if (lastComment < oldestPossible) break;
                                comments.Add(comment);
                            }
                            cursor = responseData.Cursor;
                        }
                        else
                        {
                            _loggingService.LogDisqusApiError(response.StatusCode, watchedForum);
                            cursor = null;
                        }
                    } while (cursor != null && cursor.HasNext && lastComment >= oldestPossible);
                }
                catch (Exception e)
                {
                    
                    Console.WriteLine(e);
                }
                return new WatchedEntityCommentsResult(watchedForum, comments);
            });
        }

        public async Task<IEnumerable<WatchedEntityCommentsResult>> GetLastCommentsForWatchedEntities(TimeSpan timeSpan,
            IEnumerable<WatchedForum> watchedForums)
        {
            List<WatchedEntityCommentsResult> processedForumResults = new List<WatchedEntityCommentsResult>();
            var currentForum = 0;
            foreach (var forum in watchedForums)
            {
                ++currentForum;
                Console.Write($"\rObtaining comments from {forum.Name} ({currentForum}/{watchedForums.Count()})");
                var forumResult = await GetLastCommentsForWatchedEntity(timeSpan, forum);
                processedForumResults.Add(forumResult);
            }
            return processedForumResults;
        }

        public async Task<DisqusPostDetailsRepsonse> GetPostInfoFromDisqus(string threadId)
        {
            return await Task.Run(() =>
            {
                var request = new RestRequest("/api/3.0/threads/details.json", Method.GET);
                request.Timeout = 10000;
                request.AddQueryParameter("api_key", API_KEY);
                request.AddQueryParameter("thread", threadId);
                try
                {
                    var response = _client.Execute<DisqusPostDetailsRepsonse>(request);
                    return response.Data;
                }
                catch (Exception e)
                {
                    Console.WriteLine(e);
                }

                return null;
            });
        }

        public async Task<EntityStatus> GetStatusForUser(string userId)
        {
            return await Task.Run(() =>
            {
                var request = new RestRequest("/api/3.0/users/details.json", Method.GET);
                request.Timeout = 10000;
                request.AddQueryParameter("api_key", API_KEY);
                request.AddQueryParameter("user", userId);
                try
                {
                    var response = _client.Execute<dynamic>(request);
                    if (response.StatusCode == HttpStatusCode.BadRequest && response.Data["code"] == 2)
                    {
                        if (response.Data["response"] is string responseMessage &&
                            responseMessage.Contains("Unable to find user"))
                        {
                            return EntityStatus.DELETED;
                        }
                    }

                    return EntityStatus.ALIVE;
                }
                catch (Exception e)
                {
                    Console.WriteLine(e);
                }

                return EntityStatus.ALIVE;
            });
        }
    }
}