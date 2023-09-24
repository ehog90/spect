using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using RestSharp;
using RestSharp.Serializers.NewtonsoftJson;
using SpectBackend.Entities.Disqus;
using SpectBackend.Extensions;
using SpectBackend.Interfaces;

namespace SpectBackend.Services
{
    public class DisqusExtractorService : IDisqusExtractorService
    {
        private readonly ILogger<DisqusExtractorService> _logger;
        private readonly RestClient _client;

        public async Task<DisqusExtractedData> ExtractThreadDataAsync(string threadUrl)
        {
            var request = new RestRequest("", Method.Get)
                .AddQueryParameter("url", threadUrl)
                .WithTimeout(10_000);
            try
            {
                var response =
                    await _client.ExecuteWithRetryAsync<List<DisqusExtractedData>>(request);
                return response.Data?.First();
            }
            catch (Exception)
            {
                return new DisqusExtractedData();
            }
        }

        public DisqusExtractorService(ILogger<DisqusExtractorService> logger)
        {
            _logger = logger;
            var options = new RestClientOptions
                {Encoding = Encoding.UTF8, BaseUrl = new Uri("https://extract.services.disqus.com")};
            _client = new RestClient(options, configureSerialization: s => s.UseNewtonsoftJson());
        }
    }
}