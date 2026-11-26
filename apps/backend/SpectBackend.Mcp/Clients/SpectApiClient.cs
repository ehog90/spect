using System.Net.Http.Json;

namespace SpectBackend.Mcp.Clients;

public sealed class SpectApiClient(HttpClient httpClient)
{
    public async Task<List<ApiComment>> GetCommentsInRangeAsync(string userId, DateTimeOffset from,
        DateTimeOffset to, int limit, CancellationToken cancellationToken)
    {
        var url = $"api/comments/by-user/{Uri.EscapeDataString(userId)}/range?{RangeQuery(from, to)}&limit={limit}";
        return await httpClient.GetFromJsonAsync<List<ApiComment>>(url, cancellationToken) ?? [];
    }

    public Task<long> CountCommentsInRangeAsync(string userId, DateTimeOffset from, DateTimeOffset to,
        CancellationToken cancellationToken)
    {
        var url = $"api/comments/by-user/{Uri.EscapeDataString(userId)}/count?{RangeQuery(from, to)}";
        return httpClient.GetFromJsonAsync<long>(url, cancellationToken);
    }

    public async Task<Dictionary<string, int>> GetWordCloudInRangeAsync(string userId, DateTimeOffset from,
        DateTimeOffset to, bool hungarianStem, CancellationToken cancellationToken)
    {
        var url = $"api/comments/by-user/{Uri.EscapeDataString(userId)}/word-cloud/range?{RangeQuery(from, to)}" +
                  $"&hungarianStem={hungarianStem.ToString().ToLowerInvariant()}";
        return await httpClient.GetFromJsonAsync<Dictionary<string, int>>(url, cancellationToken) ?? [];
    }

    public async Task<List<ApiComment>> GetCommentParentsAsync(string commentId, CancellationToken cancellationToken)
    {
        var url = $"api/comments/{Uri.EscapeDataString(commentId)}/parents";
        return await httpClient.GetFromJsonAsync<List<ApiComment>>(url, cancellationToken) ?? [];
    }

    public async Task<List<ApiComment>> GetCommentRepliesAsync(string commentId, int limit,
        CancellationToken cancellationToken)
    {
        var url = $"api/comments/{Uri.EscapeDataString(commentId)}/replies?limit={limit}";
        return await httpClient.GetFromJsonAsync<List<ApiComment>>(url, cancellationToken) ?? [];
    }

    public async Task<List<ApiComment>> GetCommentThreadContextAsync(string commentId, double hours, int limit,
        CancellationToken cancellationToken)
    {
        var url = $"api/comments/{Uri.EscapeDataString(commentId)}/thread-context" +
                  $"?hours={hours.ToString(System.Globalization.CultureInfo.InvariantCulture)}&limit={limit}";
        return await httpClient.GetFromJsonAsync<List<ApiComment>>(url, cancellationToken) ?? [];
    }

    private static string RangeQuery(DateTimeOffset from, DateTimeOffset to) =>
        $"from={Uri.EscapeDataString(from.ToUniversalTime().ToString("O"))}" +
        $"&to={Uri.EscapeDataString(to.ToUniversalTime().ToString("O"))}";
}

public sealed class ApiComment
{
    public string? ForumId { get; set; }
    public ApiCommentBody? CommentBody { get; set; }
    public ApiThreadBody? ThreadBody { get; set; }
}

public sealed class ApiCommentBody
{
    public string? DisqusId { get; set; }
    public DateTime Time { get; set; }
    public ApiMessageBody? Message { get; set; }
}

public sealed class ApiMessageBody
{
    public string? Raw { get; set; }
}

public sealed class ApiThreadBody
{
    public string? Name { get; set; }
    public string? Link { get; set; }
}
