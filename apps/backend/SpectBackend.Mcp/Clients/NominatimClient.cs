using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;

namespace SpectBackend.Mcp.Clients;

/// <summary>
/// Forward geocoding with the free OpenStreetMap Nominatim service (base address from <c>NOMINATIM_URL</c>, the
/// public instance by default). The public usage policy applies: at most one request per second, an identifying
/// User-Agent, and no repeated identical queries, so requests are serialised and answers are cached.
/// </summary>
public sealed class NominatimClient(HttpClient httpClient)
{
    private static readonly SemaphoreSlim Gate = new(1, 1);
    private static DateTime _lastRequest = DateTime.MinValue;
    private static readonly ConcurrentDictionary<string, (DateTime At, IReadOnlyList<GeocodeResult> Results)> Cache = new();
    private static readonly TimeSpan CacheAge = TimeSpan.FromHours(12);
    private const int MaxCacheEntries = 2000;

    public async Task<IReadOnlyList<GeocodeResult>> SearchAsync(string query, string? countryCodes, string? language,
        int limit, CancellationToken cancellationToken)
    {
        var key = string.Join('|', query.ToLowerInvariant(), countryCodes, language, limit);
        if (Cache.TryGetValue(key, out var cached) && DateTime.UtcNow - cached.At < CacheAge)
        {
            return cached.Results;
        }

        var url = "search?format=jsonv2&addressdetails=0&limit=" + limit.ToString(CultureInfo.InvariantCulture) +
                  "&q=" + Uri.EscapeDataString(query) +
                  (string.IsNullOrWhiteSpace(countryCodes) ? "" : "&countrycodes=" + Uri.EscapeDataString(countryCodes)) +
                  (string.IsNullOrWhiteSpace(language) ? "" : "&accept-language=" + Uri.EscapeDataString(language));

        string body;
        await Gate.WaitAsync(cancellationToken);
        try
        {
            var wait = TimeSpan.FromMilliseconds(1100) - (DateTime.UtcNow - _lastRequest);
            if (wait > TimeSpan.Zero)
            {
                await Task.Delay(wait, cancellationToken);
            }

            try
            {
                using var response = await httpClient.GetAsync(url, cancellationToken);
                if (!response.IsSuccessStatusCode)
                {
                    throw new InvalidOperationException(
                        $"The geocoding service (Nominatim) returned {(int)response.StatusCode}. Try again later.");
                }

                body = await response.Content.ReadAsStringAsync(cancellationToken);
            }
            finally
            {
                _lastRequest = DateTime.UtcNow;
            }
        }
        finally
        {
            Gate.Release();
        }

        var results = Parse(body);
        if (Cache.Count > MaxCacheEntries)
        {
            Cache.Clear();
        }

        Cache[key] = (DateTime.UtcNow, results);
        return results;
    }

    private static List<GeocodeResult> Parse(string body)
    {
        var results = new List<GeocodeResult>();
        using var document = JsonDocument.Parse(body);
        if (document.RootElement.ValueKind != JsonValueKind.Array)
        {
            return results;
        }

        foreach (var item in document.RootElement.EnumerateArray())
        {
            if (!TryNumber(item, "lat", out var lat) || !TryNumber(item, "lon", out var lon))
            {
                continue;
            }

            double[]? box = null;
            if (item.TryGetProperty("boundingbox", out var boxValue) && boxValue.ValueKind == JsonValueKind.Array
                && boxValue.GetArrayLength() == 4)
            {
                var parsed = boxValue.EnumerateArray()
                    .Select(v => double.TryParse(v.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture,
                        out var n) ? n : double.NaN)
                    .ToArray();
                box = parsed.Any(double.IsNaN) ? null : parsed; // south, north, west, east
            }

            string? Text(string name) => item.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String
                ? v.GetString()
                : null;

            results.Add(new GeocodeResult(Text("display_name") ?? "", lat, lon, Text("category") ?? Text("class"),
                Text("type"), item.TryGetProperty("importance", out var imp) && imp.TryGetDouble(out var importance)
                    ? Math.Round(importance, 3)
                    : null, box));
        }

        return results;
    }

    private static bool TryNumber(JsonElement item, string name, out double value)
    {
        value = 0;
        return item.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String &&
               double.TryParse(v.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out value);
    }
}

/// <param name="DisplayName">Full name of the place as OpenStreetMap writes it.</param>
/// <param name="Lat">Latitude in degrees (WGS84).</param>
/// <param name="Lon">Longitude in degrees (WGS84).</param>
/// <param name="Category">OSM category, for example <c>highway</c>, <c>place</c>.</param>
/// <param name="Type">OSM type, for example <c>residential</c>, <c>town</c>.</param>
/// <param name="Importance">Nominatim's ranking of the match (0-1); higher is more prominent.</param>
/// <param name="BoundingBox"><c>[south, north, west, east]</c> in degrees; null when unknown.</param>
public sealed record GeocodeResult(string DisplayName, double Lat, double Lon, string? Category, string? Type,
    double? Importance, double[]? BoundingBox);
