using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using RestSharp;

namespace DisqusFinderCore.Services
{
    public class DisqusCredential
    {
        public string ApiKey { get; }
        public string AccessToken { get; }
        public string Secret { get; }

        public DisqusCredential(string apiKey)
        {
            ApiKey = apiKey;
        }

        public DisqusCredential(string apiKey, string accessToken, string secret)
        {
            ApiKey = apiKey;
            AccessToken = accessToken;
            Secret = secret;
        }
    }


    public class DisqusClient : IDisqusClient
    {
        private static readonly DisqusCredential GENERAL_ACCESS =
            new DisqusCredential("E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F");

        private static readonly DisqusCredential REGOR = new DisqusCredential(
            "uR8bt5wR28qwBVXZ2zRtGAHxpwyxeb3z7Me8L52C1lTBDQ7v79o6dYmKVSqvPO7R",
            "6a053018bd3a48c197ffc8d3d4596267",
            "XAUxyRtU3TODBOGMkHs5E84sI5LQ31lzR9NyhOCKowYHmjo5U0B1tJJpT363flGk");

        private static readonly DisqusCredential REGOROBOT = new DisqusCredential(
            "tH1w3zcT5gOrv3pP1jiV5DIgv1GOwl4LN3nuYMAqGcuAeKHgymF6Fydo1RUtpA9y",
            "c1221c660ab248d5ae9c3bf30c451e0c",
            "g9uvmLTrQXJ9TygTExVNaW6OCnawVTFZptDpiigltfQ1Zmp8s9ybkhs7NpcCnSJ4");


        private readonly RestClient _client;
        private readonly ILoggingService _loggingService;

        public DisqusClient(ILoggingService loggingService)
        {
            _client = new RestClient("https://disqus.com") {Encoding = Encoding.UTF8};
            _loggingService = loggingService;
        }

        public async Task<WatchedEntityCommentsResult> GetLastCommentsForWatchedForum(TimeSpan timeSpan,
            WatchedForum watchedForum)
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
                    request.AddQueryParameter("api_key", GENERAL_ACCESS.ApiKey);
                    request.AddQueryParameter("forum", watchedForum.DisqusID);
                    request.AddQueryParameter("limit", "100");
                    if (cursor != null && cursor.HasNext) request.AddQueryParameter("cursor", cursor.Next);
                    var response = await _client.ExecuteAsync<DisqusResponse<List<DisqusComment>>>(request);
                    if (response.IsSuccessful)
                    {
                        var responseData = response.Data;
                        foreach (var comment in responseData.Response)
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

            return new WatchedEntityCommentsResult(watchedForum, comments.OrderBy(x => x.Created));
        }

        // TODO: Optimize this cursored query remove dupes.
        public async Task<List<DisqusThread>> GetLastThreadsForWatchedForum(TimeSpan timeSpan,
            WatchedForum watchedForum)
        {
            var threads = new List<DisqusThread>();
            DisqusCursor cursor = null;
            var lastComment = DateTime.Now;
            var oldestPossible = DateTime.Now.Subtract(timeSpan);
            try
            {
                do
                {
                    var request = new RestRequest("/api/3.0/forums/listThreads.json", Method.GET);
                    request.AddQueryParameter("api_key", GENERAL_ACCESS.ApiKey);
                    request.AddQueryParameter("forum", watchedForum.DisqusID);
                    request.AddQueryParameter("limit", "10");
                    if (cursor != null && cursor.HasNext) request.AddQueryParameter("cursor", cursor.Next);
                    var response = await _client.ExecuteAsync<DisqusResponse<List<DisqusThread>>>(request);
                    if (response.IsSuccessful)
                    {
                        var responseData = response.Data;
                        foreach (var forum in responseData.Response)
                        {
                            lastComment = forum.CreatedAt.ToLocalTime();
                            if (lastComment < oldestPossible) break;
                            threads.Add(forum);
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

            return threads.OrderBy(x => x.CreatedAt).ToList();
        }


        public async Task<DisqusThread> GetThreadInfoFromDisqus(string threadId)
        {
            return await Task.Run(() =>
            {
                var request = new RestRequest("/api/3.0/threads/details.json", Method.GET);
                request.Timeout = 10000;
                request.AddQueryParameter("api_key", GENERAL_ACCESS.ApiKey);
                request.AddQueryParameter("thread", threadId);
                try
                {
                    var response = _client.Execute<DisqusResponse<DisqusThread>>(request);
                    return response.Data.Response;
                }
                catch (Exception e)
                {
                    Console.WriteLine(e);
                }

                return null;
            });
        }

        public async Task<List<DisqusUser>> GetAllUsersFromForum(string forumId)
        {
            return await Task.Run(() =>
            {
                DisqusCursor cursor = null;
                var users = new List<DisqusUser>();
                try
                {
                    do
                    {
                        var request = new RestRequest("/api/3.0/forums/listMostActiveUsers.json", Method.GET);
                        request.AddQueryParameter("api_key", GENERAL_ACCESS.ApiKey);
                        request.AddQueryParameter("limit", "100");
                        request.AddQueryParameter("forum", forumId);
                        request.Timeout = 30000;
                        var response = _client.Execute<DisqusResponse<List<DisqusUser>>>(request);
                        if (cursor != null && cursor.HasNext) request.AddQueryParameter("cursor", cursor.Next);
                        if (response.IsSuccessful)
                        {
                            var responseData = response.Data;
                            users.AddRange(responseData.Response);
                            cursor = responseData.Cursor;
                        }
                        else
                        {
                            cursor = null;
                        }
                    } while (cursor != null && cursor.HasNext);
                }
                catch (Exception e)
                {
                    Console.WriteLine(e);
                }

                return users;
            });
        }

        public async Task BanFromEszhaz(DisqusUserWithPercentile disqusUser, string forumId)
        {
            var request = new RestRequest("/api/3.0/blacklists/add.json", Method.POST);
            var percentile = 100 - disqusUser.Percentile;
            request.AddParameter("api_key", REGOR.ApiKey);
            request.AddParameter("api_secret", REGOR.Secret);
            request.AddParameter("access_token", REGOR.AccessToken);
            request.AddParameter("forum", "eszhaz");
            request.AddParameter("user", $"username:{disqusUser.User.UserName}");
            request.AddParameter("notes", $"spectban: top {percentile}%, src: {forumId}");
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }

        public async Task VoteComment(Comment comment, bool isDownVote = false)
        {
            var request = new RestRequest("/api/3.0/posts/vote.json", Method.POST);
            request.AddParameter("api_key", REGOROBOT.ApiKey);
            request.AddParameter("api_secret", REGOROBOT.Secret);
            request.AddParameter("access_token", REGOROBOT.AccessToken);
            request.AddParameter("vote", isDownVote ? -1 : 1);
            request.AddParameter("post", comment.CommentBody.DisqusId);
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }

        public async Task BlockUser(string userId)
        {
            var request = new RestRequest("/api/3.0/users/block/create.json", Method.POST);
            request.AddParameter("api_key", REGOR.ApiKey);
            request.AddParameter("api_secret", REGOR.Secret);
            request.AddParameter("access_token", REGOR.AccessToken);
            request.AddParameter("user", userId);
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }
        
        public async Task ReplyToComment(string parentId, string threadId, string message)
        {
            var request = new RestRequest("/api/3.0/posts/create.json", Method.POST);
            request.AddParameter("api_key", REGOROBOT.ApiKey);
            request.AddParameter("api_secret", REGOROBOT.Secret);
            request.AddParameter("access_token", REGOROBOT.AccessToken);
            request.AddParameter("thread", threadId);
            request.AddParameter("parent", parentId);
            request.AddParameter("rating", "");
            request.AddParameter("message", message);
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }
    }
}