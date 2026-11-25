using System.Collections.Generic;
using System.Net.Http;
using System.Net.Http.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Services;

/// <summary>Client for the spect-user-worker REST API (base address from <c>USER_WORKER_URL</c>).</summary>
public sealed class UserWorkerClient(HttpClient httpClient, ILogger<UserWorkerClient> logger) : IUserWorkerClient
{
    public async Task<IReadOnlyList<string>> GetFlagbottedUserIdsAsync(CancellationToken cancellationToken)
    {
        var userIds = await GetJsonAsync<List<string>>("users/flagbotted", cancellationToken);
        return userIds ?? [];
    }

    public async Task<List<DisqusCredential>> GetRobotsAsync(CancellationToken cancellationToken)
    {
        var robots = await GetJsonAsync<List<DisqusCredential>>("robots", cancellationToken);
        return robots ?? [];
    }

    public Task<HttpResponseMessage> SendAsync(HttpMethod method, string relativeUri,
        CancellationToken cancellationToken) =>
        httpClient.SendAsync(new HttpRequestMessage(method, relativeUri), cancellationToken);

    private async Task<T?> GetJsonAsync<T>(string relativeUri, CancellationToken cancellationToken)
    {
        using var response = await httpClient.GetAsync(relativeUri, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            logger.LogError("❌ GET {Uri} returned {StatusCode}", relativeUri, (int)response.StatusCode);
            response.EnsureSuccessStatusCode();
        }

        return await response.Content.ReadFromJsonAsync<T>(cancellationToken);
    }
}
