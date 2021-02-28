using System;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Microservice;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using RestSharp;
using RestSharp.Serializers.NewtonsoftJson;

namespace DisqusFinderCore.Services
{
    public class RedisCacheClient : IRedisCacheClient
    {
        private readonly RestClient _client;

        public RedisCacheClient()
        {
            var redisHost = Environment.GetEnvironmentVariable("REDIS_WORKER_URL") ?? "http://redis:6525";
            _client = new RestClient(redisHost) {Encoding = Encoding.UTF8};
            _client.UseNewtonsoftJson();
        }

        public async Task<HashSet<string>> SearchForUsers(string searchString)
        {
            var request = new RestRequest("/cache/search", Method.GET);
            request.AddQueryParameter("searchFor", searchString);
            var response =
                await _client.ExecuteAsync<RedisUserSearchResults>(request);
            if (response.IsSuccessful)
            {
                return new HashSet<string>(response.Data.UserIDs);
            }

            return new HashSet<string>();
        }

        public async Task UpdateUser(string userId)
        {
            var request = new RestRequest("/user-update", Method.PUT);
            request.AddQueryParameter("userId", userId);
            await _client.ExecuteAsync(request);
        }

        public async Task<List<UserData>> GetUserData(HashSet<string> userIds)
        {
            var request = new RestRequest("/cache/user", Method.POST);
            request.AddJsonBody(new RedisUserRequest {UserIds = new HashSet<string>(userIds)});
            var response =
                await _client.ExecuteAsync<RedisUserResponse>(request);
            if (response.IsSuccessful)
            {
                return new List<UserData>(response.Data.Users);
            }

            return new List<UserData>();
        }
    }
}