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
    public class DisqusFetcher: IDisqusFetcher
    {
        private static readonly string API_KEY = "E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F";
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
                    var response = await _client.ExecuteTaskAsync<DisqusResponse<IEnumerable<DisqusComment>>>(request);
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
                    var response = await _client.ExecuteTaskAsync<DisqusResponse<IEnumerable<DisqusThread>>>(request);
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
    }
}