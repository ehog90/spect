using System;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using RestSharp;
using RestSharp.Serializers.NewtonsoftJson;
using SpectBackend.Entities.Disqus;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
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
            var options = new RestClientOptions { Encoding = Encoding.UTF8, BaseUrl = new Uri("https://disqus.com") };
            _client = new RestClient(options, configureSerialization: s => s.UseNewtonsoftJson());
            _logger = logger;
        }

        public async Task<DisqusThread> GetThreadInfoFromDisqus(string threadId)
        {
            var request = new RestRequest("/api/3.0/threads/details.json", Method.Get)
                .AddQueryParameter("api_key", GENERAL_ACCESS.ApiKey)
                .AddQueryParameter("thread", threadId)
                .WithTimeout(10_000);
            try
            {
                var response =
                    await _client.ExecuteWithRetryAsync<DisqusResponse<DisqusThread>>(request);
                return response.Data?.Response;
            }
            catch (Exception e)
            {
                Console.WriteLine(e);
            }

            return null;
        }

        public async Task<List<DisqusUser>> GetAllUsersFromForum(string forumId)
        {
            DisqusCursor cursor = null;
            var users = new List<DisqusUser>();
            try
            {
                do
                {
                    var request = new RestRequest("/api/3.0/forums/listMostActiveUsers.json", Method.Get)
                        .AddQueryParameter("api_key", GENERAL_ACCESS.ApiKey)
                        .AddQueryParameter("limit", "100")
                        .AddQueryParameter("forum", forumId)
                        .WithTimeout(30_000);
                    var response = await _client.ExecuteWithRetryAsync<DisqusResponse<List<DisqusUser>>>(request);
                    if (cursor != null && cursor.HasNext) request.AddQueryParameter("cursor", cursor.Next);
                    if (response.IsSuccessful)
                    {
                        var responseData = response.Data;
                        if (responseData != null)
                        {
                            users.AddRange(responseData.Response);
                            cursor = responseData.Cursor;
                        }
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
        }

        public async Task BanFromEszhaz(DisqusUser disqusUser, string forumId)
        {
            var request = new RestRequest("/api/3.0/blacklists/add.json", Method.Post)
                .AddParameter("api_key", REGOR.ApiKey)
                .AddParameter("api_secret", REGOR.Secret)
                .AddParameter("access_token", REGOR.AccessToken)
                .AddParameter("forum", "eszhaz")
                .AddParameter("user", $"username:{disqusUser.UserName}")
                .AddParameter("notes", $"spectban: src: {forumId}")
                .WithTimeout(30_000);
            await _client.ExecuteAsync(request);
        }

        public async Task UnBanFromEszhaz(DisqusUser disqusUser, string forumId)
        {
            var request = new RestRequest("/api/3.0/blacklists/remove.json", Method.Post)
                .AddParameter("api_key", REGOR.ApiKey)
                .AddParameter("api_secret", REGOR.Secret)
                .AddParameter("access_token", REGOR.AccessToken)
                .AddParameter("forum", "eszhaz")
                .AddParameter("user", $"username:{disqusUser.UserName}")
                .WithTimeout(30_000);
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

            var request = new RestRequest("/api/3.0/posts/vote.json", Method.Post)
                .AddParameter("api_key", disqusCredential.ApiKey)
                .AddParameter("api_secret", disqusCredential.Secret)
                .AddParameter("access_token", disqusCredential.AccessToken)
                .AddParameter("vote", vote)
                .AddParameter("post", comment.CommentBody.DisqusId)
                .WithTimeout(30_000);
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

            var request = new RestRequest("/api/3.0/posts/report.json", Method.Post)
                .AddParameter("api_key", disqusCredential.ApiKey)
                .AddParameter("api_secret", disqusCredential.Secret)
                .AddParameter("access_token", disqusCredential.AccessToken)
                .AddParameter("reason", reason)
                .AddParameter("post", comment.CommentBody.DisqusId)
                .WithTimeout(30_000);
            await _client.ExecuteAsync(request);
        }

        public async Task BlockUser(string userId, DisqusCredential disqusCredential)
        {
            var request = new RestRequest("/api/3.0/users/block/create.json", Method.Post)
                .AddParameter("api_key", disqusCredential.ApiKey)
                .AddParameter("api_secret", disqusCredential.Secret)
                .AddParameter("access_token", disqusCredential.AccessToken)
                .AddParameter("user", userId)
                .WithTimeout(30_000);
            await _client.ExecuteAsync(request);
        }

        public async Task UnBlockUser(string userId, DisqusCredential disqusCredential)
        {
            var request = new RestRequest("/api/3.0/users/block/delete.json", Method.Post)
                .AddParameter("api_key", disqusCredential.ApiKey)
                .AddParameter("api_secret", disqusCredential.Secret)
                .AddParameter("access_token", disqusCredential.AccessToken)
                .AddParameter("user", userId)
                .WithTimeout(30_000);
            await _client.ExecuteAsync(request);
        }

        public async Task ReplyToComment(string parentId, string threadId, string message,
            DisqusCredential disqusCredential)
        {
            var request = new RestRequest("/api/3.0/posts/create.json", Method.Post)
                .AddParameter("api_key", disqusCredential.ApiKey)
                .AddParameter("api_secret", disqusCredential.Secret)
                .AddParameter("access_token", disqusCredential.AccessToken)
                .AddParameter("thread", threadId)
                .AddParameter("parent", parentId)
                .AddParameter("rating", "")
                .AddParameter("message", message)
                .WithTimeout(30_000);
            await _client.ExecuteAsync(request);
        }
    }
}