using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;

namespace SpectBackend.Chat.Responses;

/// <summary>
/// Turns the user, comment and thread IDs Claude picked into the Spect API's own entities. Users and comments are
/// loaded from the Spect API, so they carry everything the API returns (images, votes, benchmarks, ...). The API has
/// no thread-by-ID route, so threads come from the thread data the MCP tools returned during the conversation.
/// </summary>
public sealed class EntityResolver(HttpClient spectApi, ILogger<EntityResolver> logger)
{
    private static readonly JsonSerializerOptions ApiJsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
        MaxDepth = 512
    };

    public async Task<(List<User> Users, List<Comment> Comments, List<SavedThread> Threads, List<BasicMediaInfo> Media)>
        ResolveAsync(EntitySelection selection, KnownEntities known, CancellationToken cancellationToken)
    {
        var users = FetchAllAsync<User>(selection.UserIds, id => $"api/users/{Uri.EscapeDataString(id)}",
            cancellationToken);
        var comments = FetchAllAsync<Comment>(selection.CommentIds,
            id => $"api/comments/{Uri.EscapeDataString(id)}", cancellationToken);
        List<SavedThread> threads;
        List<BasicMediaInfo> media;
        lock (known)
        {
            threads = selection.ThreadIds.Select(id => known.Threads.GetValueOrDefault(id))
                .OfType<SavedThread>().ToList();
            media = selection.MediaNames.Select(name => known.Media.GetValueOrDefault(name))
                .OfType<BasicMediaInfo>().ToList();
        }

        return (await users, await comments, threads, media);
    }

    private async Task<List<T>> FetchAllAsync<T>(IReadOnlyList<string> ids, Func<string, string> url,
        CancellationToken cancellationToken) where T : class
    {
        // Keep the order Claude gave, drop IDs the API does not know.
        var results = new ConcurrentDictionary<int, T>();
        await Parallel.ForEachAsync(ids.Select((id, index) => (id, index)),
            new ParallelOptions { MaxDegreeOfParallelism = 8, CancellationToken = cancellationToken },
            async (item, ct) =>
            {
                var entity = await FetchAsync<T>(url(item.id), ct);
                if (entity is not null)
                {
                    results[item.index] = entity;
                }
            });
        return results.OrderBy(pair => pair.Key).Select(pair => pair.Value).ToList();
    }

    private async Task<T?> FetchAsync<T>(string url, CancellationToken cancellationToken) where T : class
    {
        try
        {
            using var response = await spectApi.GetAsync(url, cancellationToken);
            if (response.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.NoContent)
            {
                return null;
            }

            response.EnsureSuccessStatusCode();
            return await response.Content.ReadFromJsonAsync<T>(ApiJsonOptions, cancellationToken);
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException)
        {
            logger.LogWarning(exception, "Could not load {Url} from the Spect API", url);
            return null;
        }
    }
}

/// <summary>The entities Claude chose to attach to its answer with the <c>show_results</c> tool.</summary>
public sealed class EntitySelection
{
    private readonly List<string> _userIds = [];
    private readonly List<string> _commentIds = [];
    private readonly List<string> _threadIds = [];
    private readonly List<string> _mediaNames = [];
    private readonly List<string> _cadreSheetUserIds = [];

    public IReadOnlyList<string> UserIds => _userIds;
    public IReadOnlyList<string> CommentIds => _commentIds;
    public IReadOnlyList<string> ThreadIds => _threadIds;
    public IReadOnlyList<string> MediaNames => _mediaNames;
    public IReadOnlyList<string> CadreSheetUserIds => _cadreSheetUserIds;

    public void Add(IEnumerable<string> userIds, IEnumerable<string> commentIds, IEnumerable<string> threadIds,
        IEnumerable<string> mediaNames, IEnumerable<string> cadreSheetUserIds)
    {
        AddDistinct(_userIds, userIds);
        AddDistinct(_commentIds, commentIds);
        AddDistinct(_threadIds, threadIds);
        AddDistinct(_mediaNames, mediaNames);
        AddDistinct(_cadreSheetUserIds, cadreSheetUserIds);
    }

    private readonly List<WordCloudBlock> _wordClouds = [];

    /// <summary>Word clouds the client builds itself, one per user (a later request for a user replaces the earlier).</summary>
    public IReadOnlyList<WordCloudBlock> WordClouds => _wordClouds;

    public void AddWordClouds(IEnumerable<WordCloudBlock> wordClouds)
    {
        foreach (var wordCloud in wordClouds)
        {
            _wordClouds.RemoveAll(existing => existing.UserId == wordCloud.UserId);
            _wordClouds.Add(wordCloud);
        }
    }

    private static void AddDistinct(List<string> target, IEnumerable<string> values)
    {
        foreach (var value in values.Select(v => v.Trim()).Where(v => v.Length > 0))
        {
            if (!target.Contains(value, StringComparer.Ordinal))
            {
                target.Add(value);
            }
        }
    }
}
