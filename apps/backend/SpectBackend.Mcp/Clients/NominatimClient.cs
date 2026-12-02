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
        var seen = new HashSet<(double, double)>();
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

            // 4 decimals are about 11 metres; matches that close are the same place for a map.
            lat = Math.Round(lat, 4);
            lon = Math.Round(lon, 4);
            if (!seen.Add((lat, lon)))
            {
                continue;
            }

            string? Text(string name) => item.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String
                ? v.GetString()
                : null;

            results.Add(new GeocodeResult(Shorten(Text("display_name") ?? ""), lat, lon, Text("type")));
        }

        return results;
    }

    /// <summary>
    /// Nominatim names list the whole hierarchy (street, district, city, county, region, postcode, country). Only
    /// the first two parts and the country are kept, which is enough to tell places apart and to say where they are.
    /// </summary>
    private static string Shorten(string displayName)
    {
        var parts = displayName.Split(", ", StringSplitOptions.RemoveEmptyEntries);
        return parts.Length <= 4 ? displayName : $"{parts[0]}, {parts[1]}, {parts[^1]}";
    }

    private static bool TryNumber(JsonElement item, string name, out double value)
    {
        value = 0;
        return item.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String &&
               double.TryParse(v.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out value);
    }
}

/// <param name="DisplayName">Short name of the place: the first two parts of the OpenStreetMap name and the country.</param>
/// <param name="Lat">Latitude in degrees (WGS84), 4 decimals.</param>
/// <param name="Lon">Longitude in degrees (WGS84), 4 decimals.</param>
/// <param name="Type">OSM type, for example <c>residential</c>, <c>town</c>, <c>city</c>; tells a street from a city.</param>
public sealed record GeocodeResult(string DisplayName, double Lat, double Lon, string? Type);
