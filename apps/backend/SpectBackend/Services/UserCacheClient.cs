using System;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using RestSharp;
using RestSharp.Serializers.NewtonsoftJson;
using SpectBackend.Entities.Microservice.Redis;
using SpectBackend.Entities.Mongo;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class RedisCacheClient : IRedisCacheClient
    {
        private readonly RestClient _client;

        public RedisCacheClient()
        {
            var options = new RestClientOptions
            {
                Encoding = Encoding.UTF8,
                BaseUrl = new Uri(Environment.GetEnvironmentVariable("USER_WORKER_URL") ?? "http://redis:6525"),
                
            };
            _client = new RestClient(options, configureSerialization: s => s.UseNewtonsoftJson());
        }

        public async Task<HashSet<string>> SearchForUsers(string searchString)
        {
            var request = new RestRequest("/cache/search", Method.Get)
                .AddQueryParameter("searchFor", searchString);
            var response =
                await _client.ExecuteAsync<RedisUserSearchResults>(request);
            if (response.Data?.UserIDs != null)
                return response.IsSuccessfulAndHasData()
                    ? new HashSet<string>(response.Data.UserIDs)
                    : new HashSet<string>();
            else
                return new HashSet<string>();
        }


        public async Task<List<UserData>> GetUserData(HashSet<string> userIds)
        {
            var request = new RestRequest("/cache/user", Method.Post)
                .AddJsonBody(new RedisUserRequest { UserIds = new HashSet<string>(userIds) });
            var response =
                await _client.ExecuteAsync<RedisUserResponse>(request);
            if (response.Data?.Users != null)
                return response.IsSuccessfulAndHasData()
                    ? new List<UserData>(response.Data.Users)
                    : new List<UserData>();
            else
                return new List<UserData>();
        }
    }
}