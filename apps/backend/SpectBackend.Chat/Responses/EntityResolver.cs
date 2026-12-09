using System.Collections.Concurrent;
using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using SpectBackend.Chat.Responses.Blocks;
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

    public async Task<(List<User> Users, List<Comment> Comments, List<SavedThread> Threads)>
        ResolveAsync(EntitySelection selection, KnownEntities known, CancellationToken cancellationToken)
    {
        var users = FetchAllAsync<User>(selection.UserIds, id => $"api/users/{Uri.EscapeDataString(id)}",
            cancellationToken);
        // The comments of the map's markers are not attached: the client loads them from the map comments block.
        var mapCommentIds = selection.MapCommentIds;
        var comments = FetchAllAsync<Comment>(selection.CommentIds.Where(id => !mapCommentIds.Contains(id)).ToList(),
            id => $"api/comments/{Uri.EscapeDataString(id)}", cancellationToken);
        List<SavedThread> threads;
        lock (known)
        {
            threads = selection.ThreadIds.Select(id => known.Threads.GetValueOrDefault(id))
                .OfType<SavedThread>().ToList();
        }

        return (await users, await comments, threads);
    }

    /// <summary>
    /// Hydrates the user choices: loads every candidate from <c>GET /api/users/{userId}</c> and builds the
    /// <c>displayName / username</c> reply of each. Candidates the API does not know are dropped, and a choice with no
    /// candidate left is dropped too.
    /// </summary>
    public async Task<List<UserChoiceBlock>> ResolveUserChoicesAsync(IReadOnlyList<UserChoiceRequest> requests,
        CancellationToken cancellationToken)
    {
        var blocks = new List<UserChoiceBlock>(requests.Count);
        foreach (var request in requests)
        {
            var users = await FetchAllAsync<User>(request.UserIds, id => $"api/users/{Uri.EscapeDataString(id)}",
                cancellationToken);
            var options = users
                .Where(user => !string.IsNullOrEmpty(user.UserId))
                .Select(user => new UserChoiceOption(user.UserId, user.LastKnownNames?.DisplayName,
                    user.LastKnownNames?.UserName,
                    UserChoiceOption.BuildReply(user.UserId, user.LastKnownNames?.DisplayName,
                        user.LastKnownNames?.UserName),
                    user))
                .ToList();
            if (options.Count > 0)
            {
                blocks.Add(new UserChoiceBlock(request.Query, options));
            }
        }

        return blocks;
    }

    /// <summary>Comments from <c>POST /api/comments/by-ids</c> (at most 1000 IDs); unknown IDs are skipped.</summary>
    public async Task<List<Comment>> FetchCommentsByIdsAsync(IReadOnlyList<string> ids,
        CancellationToken cancellationToken)
    {
        if (ids.Count == 0)
        {
            return [];
        }

        try
        {
            using var response = await spectApi.PostAsJsonAsync("api/comments/by-ids",
                new { commentIds = ids.Take(1000).ToList() }, ApiJsonOptions, cancellationToken);
            response.EnsureSuccessStatusCode();
            return await response.Content.ReadFromJsonAsync<List<Comment>>(ApiJsonOptions, cancellationToken) ?? [];
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException)
        {
            logger.LogWarning(exception, "Could not load the comments by ID from the Spect API");
            return [];
        }
    }

    /// <summary>One user from <c>GET /api/users/{userId}</c>; null when the API does not know them.</summary>
    public Task<User?> FetchUserAsync(string userId, CancellationToken cancellationToken) =>
        FetchAsync<User>($"api/users/{Uri.EscapeDataString(userId)}", cancellationToken);

    /// <summary>One watched forum from <c>GET /api/watched-forums/{disqusId}</c>; null when the API does not know it.</summary>
    public Task<WatchedForum?> FetchForumAsync(string forumId, CancellationToken cancellationToken) =>
        FetchAsync<WatchedForum>($"api/watched-forums/{Uri.EscapeDataString(forumId)}", cancellationToken);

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
    private readonly List<string> _cadreSheetUserIds = [];

    public IReadOnlyList<string> UserIds => _userIds;
    public IReadOnlyList<string> CommentIds => _commentIds;
    public IReadOnlyList<string> ThreadIds => _threadIds;
    public IReadOnlyList<string> CadreSheetUserIds => _cadreSheetUserIds;

    public void Add(IEnumerable<string> userIds, IEnumerable<string> commentIds, IEnumerable<string> threadIds,
        IEnumerable<string> cadreSheetUserIds)
    {
        AddDistinct(_userIds, userIds);
        AddDistinct(_commentIds, commentIds);
        AddDistinct(_threadIds, threadIds);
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

    private readonly List<SlidingWordCloudBlock> _slidingWordClouds = [];

    /// <summary>Sliding-window word clouds the client builds itself, one per user (a later request replaces the earlier).</summary>
    public IReadOnlyList<SlidingWordCloudBlock> SlidingWordClouds => _slidingWordClouds;

    public void AddSlidingWordClouds(IEnumerable<SlidingWordCloudBlock> wordClouds)
    {
        foreach (var wordCloud in wordClouds)
        {
            _slidingWordClouds.RemoveAll(existing => existing.UserId == wordCloud.UserId);
            _slidingWordClouds.Add(wordCloud);
        }
    }

    private readonly List<UserImagesBlock> _userImages = [];

    /// <summary>Picture lists the client loads itself, one per user (a later request for a user replaces the earlier).</summary>
    public IReadOnlyList<UserImagesBlock> UserImages => _userImages;

    public void AddUserImages(IEnumerable<UserImagesBlock> userImages)
    {
        foreach (var block in userImages)
        {
            _userImages.RemoveAll(existing => existing.UserId == block.UserId);
            _userImages.Add(block);
        }
    }

    private readonly List<HeatmapBlock> _heatmaps = [];

    /// <summary>Heatmaps the client loads itself, each user or label once.</summary>
    public IReadOnlyList<HeatmapBlock> Heatmaps => _heatmaps;

    public void AddHeatmaps(IEnumerable<HeatmapBlock> heatmaps)
    {
        foreach (var heatmap in heatmaps)
        {
            if (!_heatmaps.Contains(heatmap))
            {
                _heatmaps.Add(heatmap);
            }
        }
    }

    private readonly List<CommentSearchBlock> _commentSearches = [];

    /// <summary>Comment searches the client runs itself, each query once.</summary>
    public IReadOnlyList<CommentSearchBlock> CommentSearches => _commentSearches;

    public void AddCommentSearch(CommentSearchBlock search)
    {
        if (_commentSearches.Count < 10 && !_commentSearches.Any(search.SameQuery))
        {
            _commentSearches.Add(search);
        }
    }

    private readonly List<ForumActivityBlock> _forumActivities = [];

    /// <summary>Forum activity graphs the client loads itself, one per forum (a later request replaces the earlier).</summary>
    public IReadOnlyList<ForumActivityBlock> ForumActivities => _forumActivities;

    public void AddForumActivities(IEnumerable<ForumActivityBlock> activities)
    {
        foreach (var activity in activities)
        {
            _forumActivities.RemoveAll(existing => existing.ForumId == activity.ForumId);
            _forumActivities.Add(activity);
        }
    }

    private readonly List<RegoringSearchBlock> _regoringSearches = [];

    /// <summary>Regoring searches the client runs itself, each query once.</summary>
    public IReadOnlyList<RegoringSearchBlock> RegoringSearches => _regoringSearches;

    public void AddRegoringSearch(RegoringSearchBlock search)
    {
        if (_regoringSearches.Count < 10 && !_regoringSearches.Any(search.SameQuery))
        {
            _regoringSearches.Add(search);
        }
    }

    private readonly List<BackfillChoiceBlock> _backfillChoices = [];

    /// <summary>The backfill choice the client asks the user about; at most one (a later request replaces it).</summary>
    public IReadOnlyList<BackfillChoiceBlock> BackfillChoices => _backfillChoices;

    public void SetBackfillChoice(BackfillChoiceBlock? choice)
    {
        if (choice is null)
        {
            return;
        }

        _backfillChoices.Clear();
        _backfillChoices.Add(choice);
    }

    private readonly List<DisqusBlockChoiceBlock> _disqusBlockChoices = [];

    /// <summary>The Disqus block choice the client asks the user about; at most one (a later request replaces it).</summary>
    public IReadOnlyList<DisqusBlockChoiceBlock> DisqusBlockChoices => _disqusBlockChoices;

    public void SetDisqusBlockChoice(DisqusBlockChoiceBlock? choice)
    {
        if (choice is null)
        {
            return;
        }

        _disqusBlockChoices.Clear();
        _disqusBlockChoices.Add(choice);
    }

    private readonly List<(double Lat, double Lon, string? CommentId, string? UserId, string? Address)> _geocoded = [];

    /// <summary>Remembers a place the geocoder found, with the comment and author Claude named for it.</summary>
    public void RecordGeocode(double lat, double lon, string? commentId, string? userId, string? address)
    {
        _geocoded.Add((Math.Round(lat, 4), Math.Round(lon, 4), commentId, userId, address));
    }

    /// <summary>
    /// Fills what a marker lacks (comment, author, address) from the geocoding call that found its coordinates, so
    /// Claude does not have to repeat it in <c>show_results</c>, and it is kept when it forgets it.
    /// </summary>
    public MapMarker CompleteMarker(MapMarker marker)
    {
        var lat = Math.Round(marker.Lat, 4);
        var lon = Math.Round(marker.Lon, 4);
        var source = _geocoded.LastOrDefault(g => g.Lat == lat && g.Lon == lon &&
                                                  (marker.CommentId is null || g.CommentId is null ||
                                                   g.CommentId == marker.CommentId));
        return source == default
            ? marker
            : marker with
            {
                CommentId = marker.CommentId ?? source.CommentId,
                UserId = marker.UserId ?? source.UserId,
                Address = marker.Address ?? source.Address
            };
    }

    private readonly List<MapMarker> _mapMarkers = [];

    /// <summary>The map the client draws: one block with all markers of the turn, or none.</summary>
    /// <summary>Comment IDs of the map markers; these comments are not attached to the answer.</summary>
    public HashSet<string> MapCommentIds
    {
        get
        {
            lock (this)
            {
                return _mapMarkers.Select(marker => marker.CommentId).OfType<string>()
                    .ToHashSet(StringComparer.Ordinal);
            }
        }
    }

    public IReadOnlyList<MapBlock> Maps => _mapMarkers.Count == 0 ? [] : [new MapBlock(_mapMarkers.ToList())];

    public void AddMapMarkers(IEnumerable<MapMarker> markers)
    {
        foreach (var marker in markers)
        {
            _mapMarkers.RemoveAll(existing => existing.Lat == marker.Lat && existing.Lon == marker.Lon &&
                existing.CommentId == marker.CommentId);
            if (_mapMarkers.Count < MapBlock.MaxMarkers)
            {
                _mapMarkers.Add(marker);
            }
        }
    }

    private readonly List<UserVotesBlock> _userVotes = [];

    /// <summary>Vote blocks the client loads itself, one per user and vote filter (a later call replaces the earlier).</summary>
    public IReadOnlyList<UserVotesBlock> UserVotes => _userVotes;

    public void AddUserVotes(UserVotesBlock votes)
    {
        _userVotes.RemoveAll(existing => existing.UserId == votes.UserId && existing.Vote == votes.Vote);
        _userVotes.Add(votes);
    }

    private readonly List<UserVotesReceivedBlock> _userVotesReceived = [];

    /// <summary>Received-vote blocks the client loads itself, one per user and vote filter (a later call replaces the earlier).</summary>
    public IReadOnlyList<UserVotesReceivedBlock> UserVotesReceived => _userVotesReceived;

    public void AddUserVotesReceived(UserVotesReceivedBlock votes)
    {
        _userVotesReceived.RemoveAll(existing => existing.UserId == votes.UserId && existing.Vote == votes.Vote);
        _userVotesReceived.Add(votes);
    }

    private readonly List<UserChoiceRequest> _userChoices = [];

    /// <summary>User choices Claude asked for, one per name (a later one for the same name replaces the earlier); hydrated by <see cref="EntityResolver.ResolveUserChoicesAsync"/>.</summary>
    public IReadOnlyList<UserChoiceRequest> UserChoices => _userChoices;

    public void AddUserChoices(IEnumerable<UserChoiceRequest> choices)
    {
        foreach (var choice in choices)
        {
            _userChoices.RemoveAll(existing =>
                string.Equals(existing.Query, choice.Query, StringComparison.OrdinalIgnoreCase));
            _userChoices.Add(choice);
        }
    }

    private readonly List<UserVoteBalanceBlock> _userVoteBalances = [];

    /// <summary>Vote balance blocks the client loads itself, one per user and vote filter (a later call replaces the earlier).</summary>
    public IReadOnlyList<UserVoteBalanceBlock> UserVoteBalances => _userVoteBalances;

    public void AddUserVoteBalance(UserVoteBalanceBlock balance)
    {
        _userVoteBalances.RemoveAll(existing => existing.UserId == balance.UserId && existing.Vote == balance.Vote);
        _userVoteBalances.Add(balance);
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

/// <summary>A user choice as Claude gave it in <c>show_results</c>: the name and the candidate user IDs, not yet loaded.</summary>
public sealed record UserChoiceRequest(string Query, IReadOnlyList<string> UserIds);
