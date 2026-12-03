using System.Text.Json;
using Anthropic;
using Anthropic.Models.Beta.Messages;
using ModelContextProtocol.Protocol;
using SpectBackend.Chat.Mcp;
using SpectBackend.Chat.Responses.Blocks;

namespace SpectBackend.Chat.Responses;

/// <summary>
/// Finds the places named in a forum's comments and returns them as structured map markers, without the chat model
/// retyping any ID or coordinate: the comments are read from the MCP server, a separate small model call extracts the
/// places as JSON (<c>commentId</c>, query, label), the MCP server geocodes them, and the author of each comment comes
/// from the comment itself. Every marker therefore carries its <c>commentId</c> and <c>userId</c>.
/// </summary>
public sealed class PlaceLocator(AnthropicClient anthropic, SpectMcpTools mcp, EntityResolver entityResolver,
    ChatOptions options, ILogger<PlaceLocator> logger)
{
    public const string ToolName = "locate_places";

    /// <summary>Comments per extraction call; the calls run in parallel.</summary>
    private const int ExtractionBatch = 40;

    private const int ParallelExtractions = 4;
    private const int GeocodeBatch = 10;
    private const int MaxComments = 400;

    private const string ExtractionInstructions =
        "You find the geographic places in forum comments. The comments are a JSON array of {id, text}. " +
        "Return the places where the author of a comment was, is, is going or travelled to, or that the event they describe happened at: " +
        "a street, square, building, settlement, region or country, and also a monument, sight, bridge, mountain, lake, station, stadium or other well-known place named on its own (\"a Lánchídnál\", \"Hősök tere\", \"under the Eiffel Tower\"). " +
        "For a well-known place give the city or country from your own knowledge in the query (Lánchíd -> \"Lánchíd, Budapest\") when the comment does not say. Skip places that only appear as a name of an " +
        "organisation, a person, a product or a metaphor, and skip anything you are not sure is a place. " +
        "Reply with JSON only, no other text, in this form: " +
        "{\"places\":[{\"commentId\":\"<id of the comment>\",\"query\":\"<place name with its city or country, for the geocoder>\"," +
        "\"label\":\"<short name of the place as the comment writes it>\",\"countryCode\":\"<ISO 3166-1 alpha-2, lower case, or null>\"," +
        "\"zoom\":<5 country, 8 region, 10 city, 14 district, 17 street or building>,\"approximate\":<true when it is a vague area or direction>}]}. " +
        "Use the local or English name of the place in the query (Bécs -> Wien, Dolomitok -> Dolomites) and add the city or country when the comment or " +
        "its context gives it. A vague direction (\"Szaharától délre\") is the nearest named region with approximate true. " +
        "One entry per place and comment; a comment may have several places; a comment with none has no entry. " +
        "Copy commentId exactly. Never invent a place.";

    /// <summary>
    /// Runs the tool: reads the comments of the forum named in <paramref name="input"/>, extracts and geocodes their
    /// places, adds the markers to <paramref name="selection"/>, and returns the short result Claude gets.
    /// </summary>
    public async Task<(string Result, bool IsError)> LocateAsync(IReadOnlyDictionary<string, JsonElement> input,
        EntitySelection selection, CancellationToken cancellationToken)
    {
        var forumId = input.TryGetValue("forumId", out var forum) && forum.ValueKind == JsonValueKind.String
            ? forum.GetString()?.Trim()
            : null;
        if (string.IsNullOrEmpty(forumId))
        {
            return ("forumId is required: use the Disqus forum ID (search_forums finds it from a name).", true);
        }

        var lastThread = input.TryGetValue("lastThread", out var thread) && thread.ValueKind == JsonValueKind.True;
        var arguments = new Dictionary<string, JsonElement>
        {
            ["forumId"] = JsonSerializer.SerializeToElement(forumId),
            ["forGeolocation"] = JsonSerializer.SerializeToElement(true)
        };
        if (input.TryGetValue("limit", out var limit) && limit.TryGetInt32(out var limitValue))
        {
            arguments["limit"] = JsonSerializer.SerializeToElement(Math.Clamp(limitValue, 1, MaxComments));
        }
        else if (lastThread || !input.ContainsKey("lastHours"))
        {
            arguments["limit"] = JsonSerializer.SerializeToElement(50);
        }

        if (!lastThread && input.TryGetValue("lastHours", out var hours) && hours.ValueKind == JsonValueKind.Number)
        {
            arguments["lastHours"] = hours;
        }

        var commentsResult = await mcp.CallAsync(
            lastThread ? "get_forum_last_thread_comments" : "get_forum_comments", arguments, cancellationToken);
        if (commentsResult.IsError == true)
        {
            return (commentsResult.Content.OfType<TextContentBlock>().FirstOrDefault()?.Text
                    ?? "The comments could not be read.", true);
        }

        var json = ResultJson(commentsResult);
        var comments = new List<(string Id, string Text)>();
        if (json.ValueKind == JsonValueKind.Object && json.TryGetProperty("comments", out var list)
            && list.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in list.EnumerateArray())
            {
                if (Text(item, "id") is { } id && Text(item, "text") is { } text)
                {
                    comments.Add((id, text));
                }
            }
        }

        comments = comments.Take(MaxComments).ToList();
        if (comments.Count == 0)
        {
            return (JsonSerializer.Serialize(new { comments = 0, located = 0 }), false);
        }

        var extracted = await ExtractAsync(comments, cancellationToken);
        var known = comments.Select(c => c.Id).ToHashSet(StringComparer.Ordinal);
        var places = extracted
            .Where(place => known.Contains(place.CommentId))
            .DistinctBy(place => (place.CommentId, place.Query.ToLowerInvariant()))
            .ToList();
        var geocoded = await GeocodeAsync(places, cancellationToken);
        var authors = await AuthorsAsync(geocoded.Where(g => g.Match is not null).Select(g => g.Place.CommentId)
            .Distinct(StringComparer.Ordinal).ToList(), cancellationToken);

        var markers = geocoded
            .Where(g => g.Match is not null)
            .Select(g => new MapMarker(g.Place.Label, g.Match!.Lat, g.Match.Lon, g.Match.DisplayName,
                g.Place.CommentId, authors.GetValueOrDefault(g.Place.CommentId), g.Place.Approximate,
                g.Place.Zoom ?? ZoomOf(g.Match.Type)))
            .ToList();
        lock (selection)
        {
            selection.AddMapMarkers(markers);
        }

        var notFound = geocoded.Where(g => g.Match is null).Select(g => g.Place.Query).Distinct().ToList();
        return (JsonSerializer.Serialize(new
        {
            comments = comments.Count,
            located = markers.Count,
            notFound
        }), false);
    }

    private sealed record Place(string CommentId, string Query, string Label, string? CountryCode, int? Zoom,
        bool Approximate);

    private sealed record Geocoded(Place Place, Match? Match);

    private sealed record Match(double Lat, double Lon, string DisplayName, string? Type);

    private async Task<List<Place>> ExtractAsync(List<(string Id, string Text)> comments,
        CancellationToken cancellationToken)
    {
        var batches = comments.Chunk(ExtractionBatch).ToList();
        var results = new List<Place>[batches.Count];
        await Parallel.ForEachAsync(Enumerable.Range(0, batches.Count),
            new ParallelOptions { MaxDegreeOfParallelism = ParallelExtractions, CancellationToken = cancellationToken },
            async (index, token) => results[index] = await ExtractBatchAsync(batches[index], token));
        return results.SelectMany(r => r).ToList();
    }

    private async Task<List<Place>> ExtractBatchAsync((string Id, string Text)[] batch,
        CancellationToken cancellationToken)
    {
        try
        {
            var message = await anthropic.Beta.Messages.Create(new MessageCreateParams
            {
                Model = options.PlaceModel,
                MaxTokens = 8000,
                System = ExtractionInstructions,
                Messages =
                [
                    new BetaUserMessageParam
                    {
                        Content = JsonSerializer.Serialize(batch.Select(c => new { id = c.Id, text = c.Text }))
                    }
                ],
                OutputConfig = BetaOutputConfig.FromRawUnchecked(new Dictionary<string, JsonElement>
                {
                    ["effort"] = JsonSerializer.SerializeToElement("low")
                })
            }, cancellationToken);
            var text = string.Concat(message.Content
                .Select(block => block.TryPickText(out var textBlock) ? textBlock.Text : null).OfType<string>());
            return ParsePlaces(text);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            logger.LogWarning(exception, "Could not extract the places of {Count} comments", batch.Length);
            return [];
        }
    }

    /// <summary>Reads the JSON the extraction returned (fences and text around it are tolerated); bad entries are dropped.</summary>
    private static List<Place> ParsePlaces(string text)
    {
        var start = text.IndexOf('{');
        var end = text.LastIndexOf('}');
        if (start < 0 || end <= start)
        {
            return [];
        }

        JsonElement root;
        try
        {
            root = JsonSerializer.Deserialize<JsonElement>(text[start..(end + 1)]);
        }
        catch (JsonException)
        {
            return [];
        }

        var places = new List<Place>();
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("places", out var list)
            || list.ValueKind != JsonValueKind.Array)
        {
            return places;
        }

        foreach (var item in list.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object || Text(item, "commentId") is not { } commentId
                || Text(item, "query") is not { Length: <= 200 } query)
            {
                continue;
            }

            int? zoom = item.TryGetProperty("zoom", out var zoomValue) && zoomValue.TryGetInt32(out var z)
                ? Math.Clamp(z, 3, 18)
                : null;
            var code = Text(item, "countryCode")?.ToLowerInvariant();
            places.Add(new Place(commentId, query, Text(item, "label") ?? query,
                code is { Length: 2 } ? code : null, zoom,
                item.TryGetProperty("approximate", out var approximate) && approximate.ValueKind == JsonValueKind.True));
        }

        return places;
    }

    private async Task<List<Geocoded>> GeocodeAsync(List<Place> places, CancellationToken cancellationToken)
    {
        var chunks = places.Chunk(GeocodeBatch).ToList();
        var results = new List<Geocoded>[chunks.Count];
        await Parallel.ForEachAsync(Enumerable.Range(0, chunks.Count),
            new ParallelOptions { MaxDegreeOfParallelism = 3, CancellationToken = cancellationToken },
            async (index, token) =>
            {
                var chunk = chunks[index];
                var request = new Dictionary<string, JsonElement>
                {
                    ["places"] = JsonSerializer.SerializeToElement(chunk.Select(place => new
                    {
                        query = place.Query,
                        commentId = place.CommentId,
                        countryCodes = place.CountryCode
                    }))
                };
                var result = await mcp.CallAsync("geocode_places", request, token);
                var matches = result.IsError == true ? default : ResultJson(result);
                results[index] = chunk.Select((place, i) => new Geocoded(place, ReadMatch(matches, i))).ToList();
            });
        return results.SelectMany(r => r).ToList();
    }

    /// <summary>The match of the <paramref name="index"/>-th place of a geocode_places result (the order is kept).</summary>
    private static Match? ReadMatch(JsonElement result, int index)
    {
        if (result.ValueKind == JsonValueKind.Object && result.TryGetProperty("result", out var wrapped))
        {
            result = wrapped;
        }

        if (result.ValueKind != JsonValueKind.Array || index >= result.GetArrayLength())
        {
            return null;
        }

        var item = result[index];
        if (!item.TryGetProperty("match", out var match) || match.ValueKind != JsonValueKind.Object
            || !match.TryGetProperty("lat", out var lat) || !lat.TryGetDouble(out var latitude)
            || !match.TryGetProperty("lon", out var lon) || !lon.TryGetDouble(out var longitude))
        {
            return null;
        }

        return new Match(latitude, longitude, Text(match, "displayName") ?? "", Text(match, "type"));
    }

    private async Task<Dictionary<string, string>> AuthorsAsync(IReadOnlyList<string> commentIds,
        CancellationToken cancellationToken)
    {
        var authors = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var comment in await entityResolver.FetchCommentsByIdsAsync(commentIds, cancellationToken))
        {
            if (comment.CommentBody?.DisqusId is { } id && comment.CommentBody.Author?.UserId is { } userId)
            {
                authors.TryAdd(id, userId);
            }
        }

        return authors;
    }

    /// <summary>Suggested zoom from the OSM type of a match, when the extraction gave none.</summary>
    private static int ZoomOf(string? type) => type switch
    {
        "country" => 5,
        "state" or "region" or "county" => 8,
        "city" or "town" or "municipality" => 10,
        "village" or "suburb" or "district" or "neighbourhood" or "quarter" => 13,
        _ => 15
    };

    private static JsonElement ResultJson(CallToolResult result) =>
        result.StructuredContent is { } structured
            ? structured
            : JsonSerializer.Deserialize<JsonElement>(
                result.Content.OfType<TextContentBlock>().FirstOrDefault()?.Text ?? "[]");

    private static string? Text(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value)
        && value.ValueKind is JsonValueKind.String or JsonValueKind.Number
        && value.ToString().Trim() is { Length: > 0 } text
            ? text
            : null;
}
