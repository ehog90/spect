using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Microservice;
using DisqusFinderCore.Interfaces;
using RestSharp;

namespace DisqusFinderCore.Services
{
    public class RedisCacheClient : IRedisCacheClient
    {
        private readonly RestClient _client;

        public RedisCacheClient()
        {
            _client = new RestClient("http://192.168.1.22:6525") {Encoding = Encoding.UTF8};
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
    }
}