using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Intermediate;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Extensions;
using DisqusFinderCore.Interfaces;
using Microsoft.Extensions.Logging;
using RestSharp;

namespace DisqusFinderCore.Services
{
    public class DisqusClient : IDisqusClient
    {
        private static readonly DisqusCredential GENERAL_ACCESS =
            new DisqusCredential("E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F");

        public static readonly DisqusCredential REGOR = new DisqusCredential(
            "uR8bt5wR28qwBVXZ2zRtGAHxpwyxeb3z7Me8L52C1lTBDQ7v79o6dYmKVSqvPO7R",
            "6a053018bd3a48c197ffc8d3d4596267",
            "XAUxyRtU3TODBOGMkHs5E84sI5LQ31lzR9NyhOCKowYHmjo5U0B1tJJpT363flGk");

        public static readonly DisqusCredential REGOROBOT = new DisqusCredential(
            "LmeBi1LG6aZP8qUbkge3bmnDRDVRILCxCLvgAA6S7fDvYbo23nfA7NPlrA5nA3Fi",
            "b2cc4473878e4d03b723addf264cafaa",
            "ldEpGhhApCjC7wbJQvGWaSRaAfxX1A2xb8j6tDX64OxQqVLXEZHRB1Dq39h58iqY");


        private readonly RestClient _client;
        private readonly ILogger<DisqusClient> _logger;

        public DisqusClient(ILogger<DisqusClient> logger)
        {
            _client = new RestClient("https://disqus.com") {Encoding = Encoding.UTF8};
            _logger = logger;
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
                    var response =
                        await _client.ExecuteWithRetryAsync<DisqusResponse<List<DisqusComment>>>(request);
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
                        _logger.LogWarning(
                            $"Comment fetching failed ({watchedForum}): {response.StatusCode}, {request.Resource}");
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
                    var response =
                        await _client.ExecuteWithRetryAsync<DisqusResponse<List<DisqusThread>>>(request);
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
                        _logger.LogWarning(
                            $"Comment fetching failed ({watchedForum}): {response.StatusCode}, {request.Resource}");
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
            return await Task.Run(async () =>
            {
                var request = new RestRequest("/api/3.0/threads/details.json", Method.GET);
                request.Timeout = 10000;
                request.AddQueryParameter("api_key", GENERAL_ACCESS.ApiKey);
                request.AddQueryParameter("thread", threadId);
                try
                {
                    var response =
                        await _client.ExecuteWithRetryAsync<DisqusResponse<DisqusThread>>(request);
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
            return await Task.Run(async () =>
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
                        var response = await _client.ExecuteWithRetryAsync<DisqusResponse<List<DisqusUser>>>(request);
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

        public async Task UnBanFromEszhaz(DisqusUserWithPercentile disqusUser, string forumId)
        {
            var request = new RestRequest("/api/3.0/blacklists/remove.json", Method.POST);
            var percentile = 100 - disqusUser.Percentile;
            request.AddParameter("api_key", REGOR.ApiKey);
            request.AddParameter("api_secret", REGOR.Secret);
            request.AddParameter("access_token", REGOR.AccessToken);
            request.AddParameter("forum", "eszhaz");
            request.AddParameter("user", $"username:{disqusUser.User.UserName}");
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }

        public async Task VoteComment(Comment comment, VoteDirection voteDirection, DisqusCredential disqusCredential)
        {
            var vote = voteDirection switch
            {
                VoteDirection.UP => 1,
                VoteDirection.DOWN => -1,
                VoteDirection.REMOVE => 0,
                _ => 0
            };

            var request = new RestRequest("/api/3.0/posts/vote.json", Method.POST);
            request.AddParameter("api_key", disqusCredential.ApiKey);
            request.AddParameter("api_secret", disqusCredential.Secret);
            request.AddParameter("access_token", disqusCredential.AccessToken);
            request.AddParameter("vote", vote);
            request.AddParameter("post", comment.CommentBody.DisqusId);
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }

        public async Task ReportComment(Comment comment, DisqusCredential disqusCredential,
            ReportReason reportReason = ReportReason.SPAM)
        {
            // Not sure how this serialize enums.
            var reason = reportReason switch
            {
                ReportReason.HARASSMENT => 0,
                ReportReason.SPAM => 1,
                ReportReason.INAPPROPRIATE_CONTENT => 2,
                ReportReason.THREAT => 3,
                ReportReason.IMPERSONATION => 4,
                ReportReason.PRIVATE_INFORMATION => 5,
                ReportReason.DISAGREE => 6,
                _ => 0
            };

            var request = new RestRequest("/api/3.0/posts/report.json", Method.POST);
            request.AddParameter("api_key", disqusCredential.ApiKey);
            request.AddParameter("api_secret", disqusCredential.Secret);
            request.AddParameter("access_token", disqusCredential.AccessToken);
            request.AddParameter("reason", reason);
            request.AddParameter("post", comment.CommentBody.DisqusId);
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }

        public async Task BlockUser(string userId, DisqusCredential disqusCredential)
        {
            var request = new RestRequest("/api/3.0/users/block/create.json", Method.POST);
            request.AddParameter("api_key", disqusCredential.ApiKey);
            request.AddParameter("api_secret", disqusCredential.Secret);
            request.AddParameter("access_token", disqusCredential.AccessToken);
            request.AddParameter("user", userId);
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }

        public async Task UnBlockUser(string userId, DisqusCredential disqusCredential)
        {
            var request = new RestRequest("/api/3.0/users/block/delete.json", Method.POST);
            request.AddParameter("api_key", disqusCredential.ApiKey);
            request.AddParameter("api_secret", disqusCredential.Secret);
            request.AddParameter("access_token", disqusCredential.AccessToken);
            request.AddParameter("user", userId);
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }

        public async Task ReplyToComment(string parentId, string threadId, string message,
            DisqusCredential disqusCredential)
        {
            var request = new RestRequest("/api/3.0/posts/create.json", Method.POST);
            request.AddParameter("api_key", disqusCredential.ApiKey);
            request.AddParameter("api_secret", disqusCredential.Secret);
            request.AddParameter("access_token", disqusCredential.AccessToken);
            request.AddParameter("thread", threadId);
            request.AddParameter("parent", parentId);
            request.AddParameter("rating", "");
            request.AddParameter("message", message);
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }
    }
}