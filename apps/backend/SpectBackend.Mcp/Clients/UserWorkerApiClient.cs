using System.Globalization;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace SpectBackend.Mcp.Clients;

/// <summary>Client for the spect-user-worker user search and lookup routes (base address from <c>USER_WORKER_URL</c>).</summary>
public sealed class UserWorkerApiClient(HttpClient httpClient)
{
    private static readonly JsonSerializerOptions JsonOptions = JsonSerializerOptions.Web;

    public async Task<List<WorkerUser>> SearchAsync(string keyword, int limit, CancellationToken cancellationToken)
    {
        var url = $"search?keyword={Uri.EscapeDataString(keyword)}&limit={limit.ToString(CultureInfo.InvariantCulture)}";
        using var response = await httpClient.GetAsync(url, cancellationToken);
        await EnsureSuccessAsync(response, url, cancellationToken);
        return await response.Content.ReadFromJsonAsync<List<WorkerUser>>(JsonOptions, cancellationToken) ?? [];
    }

    public async Task<List<WorkerUser>> GetByIdsAsync(IReadOnlyCollection<string> userIds,
        CancellationToken cancellationToken)
    {
        using var response = await httpClient.PostAsJsonAsync("user", new { userIds }, JsonOptions,
            cancellationToken);
        await EnsureSuccessAsync(response, "user", cancellationToken);
        return await response.Content.ReadFromJsonAsync<List<WorkerUser>>(JsonOptions, cancellationToken) ?? [];
    }

    /// <summary>Creates or replaces the Disqus block of a user (<c>PUT /users/{userId}/disqus-block</c>); returns the updated user.</summary>
    public Task<JsonElement> SetDisqusBlockAsync(string userId, string type, CancellationToken cancellationToken) =>
        SendDisqusBlockAsync(HttpMethod.Put,
            $"users/{Uri.EscapeDataString(userId)}/disqus-block?type={Uri.EscapeDataString(type)}", cancellationToken);

    /// <summary>Lifts the Disqus block of a user (<c>DELETE /users/{userId}/disqus-block</c>); returns the updated user.</summary>
    public Task<JsonElement> LiftDisqusBlockAsync(string userId, CancellationToken cancellationToken) =>
        SendDisqusBlockAsync(HttpMethod.Delete, $"users/{Uri.EscapeDataString(userId)}/disqus-block", cancellationToken);

    private async Task<JsonElement> SendDisqusBlockAsync(HttpMethod method, string url, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, url);
        using var response = await httpClient.SendAsync(request, cancellationToken);
        if (response.StatusCode == System.Net.HttpStatusCode.BadRequest)
        {
            var detail = await response.Content.ReadAsStringAsync(cancellationToken);
            throw new InvalidOperationException(
                $"The Disqus block was refused (the owner's profile cannot be blocked, or the type is invalid): {detail}");
        }

        await EnsureSuccessAsync(response, url, cancellationToken);
        return await response.Content.ReadFromJsonAsync<JsonElement>(JsonOptions, cancellationToken);
    }

    private static async Task EnsureSuccessAsync(HttpResponseMessage response, string url,
        CancellationToken cancellationToken)
    {
        if (response.IsSuccessStatusCode)
        {
            return;
        }

        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        throw new InvalidOperationException(
            $"User worker returned {(int)response.StatusCode} for {url}: {body}");
    }
}

/// <summary>The fields of a cached user (<c>IUserBasic</c>) that the MCP tools expose.</summary>
public sealed class WorkerUser
{
    public string UserId { get; set; } = string.Empty;
    public string? Status { get; set; }
    public string? Label { get; set; }
    /// <summary>Active tiered Disqus block (<c>disqusBlocked</c>); null when the user is not blocked.</summary>
    public WorkerUserBlock? DisqusBlocked { get; set; }
    public string? CustomName { get; set; }
    /// <summary>Other names the user goes by (<c>otherNames</c>), absent for most users; used after the custom name and before the Disqus names.</summary>
    [JsonConverter(typeof(SingleOrArrayConverter<string>))]
    public List<string>? OtherNames { get; set; }
    [JsonConverter(typeof(SingleOrArrayConverter<WorkerUserName>))]
    public List<WorkerUserName> LastKnownNames { get; set; } = [];
}

public sealed class WorkerUserBlock
{
    public string? Type { get; set; }
    public DateTime? Since { get; set; }
    public DateTime? Until { get; set; }
}

public sealed class WorkerUserName
{
    public string? DisplayName { get; set; }
    public string? UserName { get; set; }
}
