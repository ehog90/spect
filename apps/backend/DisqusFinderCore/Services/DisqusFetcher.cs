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
    public class DisqusFetcher : IDisqusFetcher
    {
        private static readonly string API_KEY = "E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F";
        private static readonly string API_KEY_OWN = "uR8bt5wR28qwBVXZ2zRtGAHxpwyxeb3z7Me8L52C1lTBDQ7v79o6dYmKVSqvPO7R";
        private static readonly string ACCESS_TOKEN = "6a053018bd3a48c197ffc8d3d4596267";

        private static readonly string API_SECRET =
            "XAUxyRtU3TODBOGMkHs5E84sI5LQ31lzR9NyhOCKowYHmjo5U0B1tJJpT363flGk";

        private readonly RestClient _client;
        private readonly ILoggingService _loggingService;

        public DisqusFetcher(ILoggingService loggingService)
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
                    request.AddQueryParameter("api_key", API_KEY);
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
                    request.AddQueryParameter("api_key", API_KEY);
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
                request.AddQueryParameter("api_key", API_KEY);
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
                        request.AddQueryParameter("api_key", API_KEY);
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
            request.AddParameter("api_key", API_KEY_OWN);
            request.AddParameter("api_secret", API_SECRET);
            request.AddParameter("access_token", ACCESS_TOKEN);
            request.AddParameter("forum", "eszhaz");
            request.AddParameter("user", $"username:{disqusUser.User.UserName}");
            request.AddParameter("notes", $"spectban: top {percentile}%, src: {forumId}");
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }
        
        public async Task VoteComment(Comment comment, bool isDownVote = false)
        {
            var request = new RestRequest("/api/3.0/posts/vote.json", Method.POST);
            request.AddParameter("api_key", API_KEY_OWN);
            request.AddParameter("api_secret", API_SECRET);
            request.AddParameter("access_token", ACCESS_TOKEN);
            request.AddParameter("vote", isDownVote ? -1 : 1);
            request.AddParameter("post", comment.CommentBody.DisqusId);
            request.Timeout = 30000;
            await _client.ExecuteAsync(request);
        }
    }
}