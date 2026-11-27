using System.Net.Http.Json;
using System.Text.Json;

namespace SpectBackend.Mcp.Clients;

public sealed class SpectApiClient(HttpClient httpClient)
{
    // Reply trees nest two JSON levels per reply; the API itself serializes with a MaxDepth of 512.
    private static readonly JsonSerializerOptions ApiJsonOptions =
        new(JsonSerializerDefaults.Web) { MaxDepth = 512 };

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

    public async Task<List<ApiSavedThread>> GetLastThreadsAsync(int hours, string? search, int limit,
        CancellationToken cancellationToken)
    {
        var url = $"api/threads?hours={hours}&limit={limit}{SearchQuery(search)}";
        return await httpClient.GetFromJsonAsync<List<ApiSavedThread>>(url, cancellationToken) ?? [];
    }

    public async Task<List<ApiSavedThread>> GetThreadsTodayAsync(string? search, int limit,
        CancellationToken cancellationToken)
    {
        var url = $"api/threads/today?limit={limit}{SearchQuery(search)}";
        return await httpClient.GetFromJsonAsync<List<ApiSavedThread>>(url, cancellationToken) ?? [];
    }

    public async Task<List<ApiSavedThread>> SearchThreadsAsync(string searchString, int limit,
        CancellationToken cancellationToken)
    {
        var url = $"api/threads/search?searchString={Uri.EscapeDataString(searchString)}&limit={limit}";
        return await httpClient.GetFromJsonAsync<List<ApiSavedThread>>(url, cancellationToken) ?? [];
    }

    /// <summary>Returns null when the thread does not exist.</summary>
    public Task<List<ApiThreadStatPoint>?> GetThreadStatsAsync(string threadId, int hours,
        CancellationToken cancellationToken) =>
        GetOrNullAsync<List<ApiThreadStatPoint>>(
            $"api/threads/{Uri.EscapeDataString(threadId)}/stats?hours={hours}", cancellationToken);

    /// <summary>Returns null when the thread does not exist.</summary>
    public Task<ApiChronologyView?> GetThreadChronologyAsync(string threadId, int limit, string? cursor,
        CancellationToken cancellationToken)
    {
        var url = $"api/threads/chronology/{Uri.EscapeDataString(threadId)}?limit={limit}";
        if (!string.IsNullOrEmpty(cursor))
        {
            url += $"&cursor={Uri.EscapeDataString(cursor)}";
        }

        return GetOrNullAsync<ApiChronologyView>(url, cancellationToken);
    }

    /// <summary>Returns null when the comment does not exist.</summary>
    public Task<ApiComment?> GetCommentAsync(string commentId, CancellationToken cancellationToken) =>
        GetOrNullAsync<ApiComment>($"api/comments/{Uri.EscapeDataString(commentId)}", cancellationToken);

    public async Task<List<ApiRecentUserActivity>> GetRecentUserActivityAsync(CancellationToken cancellationToken) =>
        await httpClient.GetFromJsonAsync<List<ApiRecentUserActivity>>("api/users/recent-user-activity",
            cancellationToken) ?? [];

    public async Task<List<ApiWatchedForum>> GetWatchedForumsAsync(CancellationToken cancellationToken) =>
        await httpClient.GetFromJsonAsync<List<ApiWatchedForum>>("api/watched-forums", cancellationToken) ?? [];

    /// <summary>Returns null when the forum is not watched.</summary>
    public Task<ApiWatchedForum?> GetWatchedForumAsync(string disqusId, CancellationToken cancellationToken) =>
        GetOrNullAsync<ApiWatchedForum>($"api/watched-forums/{Uri.EscapeDataString(disqusId)}", cancellationToken);

    public async Task<List<ApiComment>> GetLastRegoringsAsync(int days, string? forumId, int limit, int offset,
        CancellationToken cancellationToken)
    {
        var url = $"api/comments/last-regorings?days={days}&limit={limit}&offset={offset}";
        if (!string.IsNullOrWhiteSpace(forumId))
        {
            url += $"&forumId={Uri.EscapeDataString(forumId)}";
        }

        return await httpClient.GetFromJsonAsync<List<ApiComment>>(url, cancellationToken) ?? [];
    }

    /// <summary>The newest threads of a forum, by creation time descending (<c>GET /api/threads/by-forum/{forumId}</c>).</summary>
    public async Task<List<ApiSavedThread>> GetForumThreadsAsync(string forumId, int limit, DateTimeOffset? before,
        CancellationToken cancellationToken)
    {
        var url = $"api/threads/by-forum/{Uri.EscapeDataString(forumId)}?limit={limit}";
        if (before is { } cutoff)
        {
            url += $"&before={Uri.EscapeDataString(cutoff.ToUniversalTime().ToString("O"))}";
        }

        return await httpClient.GetFromJsonAsync<List<ApiSavedThread>>(url, cancellationToken) ?? [];
    }

    /// <summary>A user's saved pictures, newest first (<c>GET /api/media/by-user/{userId}</c>).</summary>
    public async Task<List<ApiMediaInfo>> GetUserMediaAsync(string userId, string imageKind, string? forumId,
        int limit, CancellationToken cancellationToken)
    {
        var url = $"api/media/by-user/{Uri.EscapeDataString(userId)}?limit={limit}&imageKind={imageKind}" +
                  $"&forumId={Uri.EscapeDataString(string.IsNullOrWhiteSpace(forumId) ? "ALL" : forumId)}";
        return await httpClient.GetFromJsonAsync<List<ApiMediaInfo>>(url, cancellationToken) ?? [];
    }

    // The API returns all regorings of a user, so the stream is read only until enough comments arrived.
    public Task<List<ApiComment>> GetUserRegoringsAsync(string userId, int limit, CancellationToken cancellationToken) =>
        ReadCommentStreamAsync($"api/comments/last-regorings/{Uri.EscapeDataString(userId)}/stream", limit,
            cancellationToken);

    public Task<List<ApiComment>> SearchCommentsAsync(IReadOnlyCollection<string> texts, bool matchAll,
        IReadOnlyCollection<string> userIds, IReadOnlyCollection<string> forumIds, int limit, string? before,
        CancellationToken cancellationToken)
    {
        var query = new List<string> { $"limit={limit}" };
        query.AddRange(texts.Select(text => $"texts={Uri.EscapeDataString(text)}"));
        query.AddRange(userIds.Select(userId => $"userIds={Uri.EscapeDataString(userId)}"));
        query.AddRange(forumIds.Select(forumId => $"forumIds={Uri.EscapeDataString(forumId)}"));
        if (!string.IsNullOrEmpty(before))
        {
            query.Add($"before={Uri.EscapeDataString(before)}");
        }

        var url = $"api/comments/search-v2-sse/{(matchAll ? "AND" : "OR")}?{string.Join('&', query)}";
        return ReadCommentStreamAsync(url, limit, cancellationToken);
    }

    private async Task<List<ApiComment>> ReadCommentStreamAsync(string url, int max,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await httpClient.SendAsync(request, HttpCompletionOption.ResponseHeadersRead,
            cancellationToken);
        if (response.StatusCode == System.Net.HttpStatusCode.BadRequest)
        {
            throw new ArgumentException("The API rejected the request; check the cursor and the filters.");
        }

        response.EnsureSuccessStatusCode();
        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var reader = new StreamReader(stream);
        var comments = new List<ApiComment>();
        while (comments.Count < max && await reader.ReadLineAsync(cancellationToken) is { } line)
        {
            if (!line.StartsWith("data:", StringComparison.Ordinal))
            {
                continue;
            }

            var comment = JsonSerializer.Deserialize<ApiComment>(line.AsSpan("data:".Length), ApiJsonOptions);
            if (comment is not null)
            {
                comments.Add(comment);
            }
        }

        return comments;
    }

    private static string SearchQuery(string? search) =>
        string.IsNullOrWhiteSpace(search) ? string.Empty : $"&search={Uri.EscapeDataString(search)}";

    private async Task<T?> GetOrNullAsync<T>(string url, CancellationToken cancellationToken) where T : class
    {
        using var response = await httpClient.GetAsync(url, cancellationToken);
        if (response.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return null;
        }

        if (response.StatusCode == System.Net.HttpStatusCode.BadRequest)
        {
            throw new ArgumentException(await response.Content.ReadAsStringAsync(cancellationToken));
        }

        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<T>(ApiJsonOptions, cancellationToken);
    }
}

public sealed class ApiComment
{
    public string? ForumId { get; set; }
    public ApiCommentBody? CommentBody { get; set; }
    public ApiThreadBody? ThreadBody { get; set; }
    public List<ApiSavedMedia>? Images { get; set; }
}

public sealed class ApiSavedMedia
{
    public string? Name { get; set; }
    public string? Path { get; set; }
    public float? Version { get; set; }
    public bool IsAnimated { get; set; }
}

/// <summary>A saved picture as the media list routes return it (<c>BasicMediaInfo</c>).</summary>
public sealed class ApiMediaInfo
{
    public string? Name { get; set; }
    public string? AuthorId { get; set; }
    public bool IsAnimated { get; set; }
    public DateTime LastTime { get; set; }
    public string? ResolvedUrl { get; set; }
    public string? LastForum { get; set; }
    public int CommentsCount { get; set; }
    public long Size { get; set; }
    public string? LastUserId { get; set; }
    public string? LastUserName { get; set; }
    public float? Version { get; set; }
    public string? Path { get; set; }
}

public sealed class ApiCommentBody
{
    public string? DisqusId { get; set; }
    public DateTime Time { get; set; }
    public ApiMessageBody? Message { get; set; }
    public ApiAuthorBody? Author { get; set; }
}

public sealed class ApiAuthorBody
{
    public string? UserId { get; set; }
    public string? DisplayName { get; set; }
    public string? UserName { get; set; }
}

public sealed class ApiMessageBody
{
    public string? Raw { get; set; }
}

public sealed class ApiThreadBody
{
    public string? ThreadId { get; set; }
    public string? Name { get; set; }
    public string? Link { get; set; }
}

public sealed class ApiSavedThread
{
    public string? ThreadId { get; set; }
    public string? CleanTitle { get; set; }
    public string? Title { get; set; }
    public string? Link { get; set; }
    public string? Slug { get; set; }
    public string? ForumId { get; set; }
    public DateTime Created { get; set; }
    public DateTime LastPush { get; set; }
    public int CommentCount { get; set; }
}

public sealed class ApiThreadStatPoint
{
    public DateTime Bucket { get; set; }
    public int Comments { get; set; }
    public int Votes { get; set; }
}

public sealed class ApiChronologyView
{
    public List<ApiChronologyNode> Chronology { get; set; } = [];
    public ApiSavedThread? Thread { get; set; }
    public Dictionary<string, int>? ParticipatedUsers { get; set; }
    public string? NextCursor { get; set; }
}

public sealed class ApiChronologyNode
{
    public ApiComment? Comment { get; set; }
    public List<ApiChronologyNode> Children { get; set; } = [];
}

public sealed class ApiWatchedForum
{
    public string? DisqusId { get; set; }
    public string? Name { get; set; }
    public bool Deactivated { get; set; }
}

public sealed class ApiRecentUserActivity
{
    public string? ForumId { get; set; }
    public List<ApiRecentUserActivityEntry> Activity { get; set; } = [];
}

public sealed class ApiRecentUserActivityEntry
{
    public string? UserId { get; set; }
    public DateTime LastTime { get; set; }
    public int Count { get; set; }
}
