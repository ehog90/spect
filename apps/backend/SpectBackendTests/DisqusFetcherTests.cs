using System;
using Microsoft.Extensions.Logging;
using Moq;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;
using SpectBackend.Services;
using Xunit;

namespace SpectBackendTests
{
    public class DisqusFetcherTests
    {
        private IDisqusClient _disqusClient;

        [Fact]
        async void TestDisqusFetcher()
        {
            var results = await _disqusClient.GetLastCommentsForWatchedForum(TimeSpan.FromMinutes(10),
                new WatchedForum {DisqusID = "preshaz-1"});
            Assert.NotNull(results);
        }

        public DisqusFetcherTests()
        {
            var mockLoggingService = new Mock<ILogger<DisqusClient>>();
            _disqusClient = new DisqusClient(mockLoggingService.Object);
        }
    }
}