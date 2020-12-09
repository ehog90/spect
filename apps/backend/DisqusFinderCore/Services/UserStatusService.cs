using System;
using System.Net;
using System.Text;
using System.Threading.Tasks;
using DisqusFinderCore.Entities;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.Extensions.Logging;
using RestSharp;

namespace DisqusFinderCore.Services
{
    public class UserStatusService : IUserStatusService
    {
        private static readonly string API_KEY = "E8Uh5l5fHZ6gD8U3KycjAIAk46f68Zw7C6eW8WSjZvCLXebZ7p0r1yrYDrLilk2F";
        private readonly RestClient _client;
        private readonly ILogger<UserStatusService> _logger;

        public UserStatusService(ILogger<UserStatusService> logger)
        {
            _logger = logger;
            _client = new RestClient("https://disqus.com") {Encoding = Encoding.UTF8};
        }

        public async Task<Tuple<EntityStatus, DisqusUser>> GetStatusForUser(string userId)
        {
            var request = new RestRequest("/api/3.0/users/details.json", Method.GET);
            request.Timeout = 10000;
            request.AddQueryParameter("api_key", API_KEY);
            request.AddQueryParameter("user", userId);
            IRestResponse<DisqusResponse<DisqusDetailedUser>> response;
            try
            {
                response = await _client.ExecuteAsync<DisqusResponse<DisqusDetailedUser>>(request);
                var rawContent = response.Content;

                if (response.StatusCode == HttpStatusCode.BadRequest)
                    if (rawContent.Contains($"Unable to find user '{userId}'"))
                        return Tuple.Create<EntityStatus, DisqusUser>(EntityStatus.DELETED, null);
                if (response.Data != null)
                    return Tuple.Create(EntityStatus.ALIVE, DisqusUser.FromDetailed(response.Data.Response));
                return Tuple.Create<EntityStatus, DisqusUser>(EntityStatus.ALIVE, null);
            }
            catch (Exception e)
            {
                _logger.LogError(e.ToString());
            }

            return Tuple.Create<EntityStatus, DisqusUser>(EntityStatus.ALIVE, null);
        }
    }
}