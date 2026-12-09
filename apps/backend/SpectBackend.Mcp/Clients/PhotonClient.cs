using System.Collections.Concurrent;
using System.Globalization;
using System.Text;
using System.Text.Json;

namespace SpectBackend.Mcp.Clients;

/// <summary>
/// Forward geocoding with Photon (OpenStreetMap data, base address from <c>PHOTON_URL</c>, the public Komoot
/// instance by default). It has no one-request-per-second rule, so requests run in parallel (at most
/// <see cref="MaxParallel"/> at once). Photon always returns its nearest fuzzy match, even for a street it does not
/// know, so a match whose name does not contain the first part of the query as whole words ("Bécs" is not "Becskeháza") is dropped: the geocoder chain then falls back
/// to the next geocoder (Nominatim), which says "not found" honestly.
/// </summary>
public sealed class PhotonClient(HttpClient httpClient) : IGeocoder
{
    public const string GeocoderName = "photon";

    public string Name => GeocoderName;

    private const int MaxParallel = 4;
    private static readonly SemaphoreSlim Gate = new(MaxParallel, MaxParallel);
    private static readonly ConcurrentDictionary<string, (DateTime At, IReadOnlyList<GeocodeResult> Results)> Cache = new();
    private static readonly TimeSpan CacheAge = TimeSpan.FromHours(12);
    private const int MaxCacheEntries = 2000;

    // Photon names places in these languages only (plus the local name by default); Hungarian is not among them.
    private static readonly HashSet<string> Languages = new(["en", "de", "fr"], StringComparer.Ordinal);

    public async Task<IReadOnlyList<GeocodeResult>> SearchAsync(string query, string? countryCodes, string? language,
        int limit, CancellationToken cancellationToken)
    {
        var key = string.Join('|', query.ToLowerInvariant(), countryCodes, language, limit);
        if (Cache.TryGetValue(key, out var cached) && DateTime.UtcNow - cached.At < CacheAge)
        {
            return cached.Results;
        }

        var countries = (countryCodes ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(code => code.ToUpperInvariant()).ToHashSet(StringComparer.Ordinal);
        // The country filter is applied here, so ask for more matches to keep some after it.
        var ask = countries.Count > 0 ? Math.Min(limit * 4, 15) : Math.Min(limit * 2, 10);
        var lang = language is not null && Languages.Contains(language.Trim().ToLowerInvariant())
            ? "&lang=" + language.Trim().ToLowerInvariant()
            : "";
        var url = "api/?limit=" + ask.ToString(CultureInfo.InvariantCulture) + lang + "&q=" + Uri.EscapeDataString(query);

        string body;
        await Gate.WaitAsync(cancellationToken);
        try
        {
            using var response = await httpClient.GetAsync(url, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                throw new InvalidOperationException($"The geocoding service (Photon) returned {(int)response.StatusCode}.");
            }

            body = await response.Content.ReadAsStringAsync(cancellationToken);
        }
        finally
        {
            Gate.Release();
        }

        var results = Parse(body, query, countries, limit);
        if (Cache.Count > MaxCacheEntries)
        {
            Cache.Clear();
        }

        Cache[key] = (DateTime.UtcNow, results);
        return results;
    }

    private static List<GeocodeResult> Parse(string body, string query, HashSet<string> countries, int limit)
    {
        var results = new List<GeocodeResult>();
        var seen = new HashSet<(double, double)>();
        var wanted = Normalize(query.Split(',')[0]);
        using var document = JsonDocument.Parse(body);
        if (!document.RootElement.TryGetProperty("features", out var features) || features.ValueKind != JsonValueKind.Array)
        {
            return results;
        }

        foreach (var feature in features.EnumerateArray())
        {
            if (!feature.TryGetProperty("properties", out var props) || !feature.TryGetProperty("geometry", out var geometry)
                || !geometry.TryGetProperty("coordinates", out var coordinates) || coordinates.GetArrayLength() < 2
                || !coordinates[0].TryGetDouble(out var lon) || !coordinates[1].TryGetDouble(out var lat))
            {
                continue;
            }

            string? Text(string name) => props.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String
                ? v.GetString()
                : null;

            if (countries.Count > 0 && (Text("countrycode") is not { } code || !countries.Contains(code.ToUpperInvariant())))
            {
                continue;
            }

            var street = Text("street");
            var name = Text("name") ?? (street is null ? null : $"{street} {Text("housenumber")}".Trim());
            var city = Text("city") ?? Text("county") ?? Text("state");
            if (name is null)
            {
                continue;
            }

            // A fuzzy match for a place Photon does not know: the first part of the query is nowhere in it.
            var haystack = Normalize(string.Join(' ', name, street, city, Text("district"), Text("state"), Text("country")));
            if (wanted.Length > 0 && !$" {haystack} ".Contains($" {wanted} ", StringComparison.Ordinal))
            {
                continue;
            }

            lat = Math.Round(lat, 4);
            lon = Math.Round(lon, 4);
            if (!seen.Add((lat, lon)))
            {
                continue;
            }

            var display = string.Join(", ", new[] { name, city, Text("country") }
                .Where(part => !string.IsNullOrWhiteSpace(part)).Distinct(StringComparer.OrdinalIgnoreCase));
            results.Add(new GeocodeResult(display, lat, lon, Text("type") ?? Text("osm_value")));
            if (results.Count == limit)
            {
                break;
            }
        }

        return results;
    }

    /// <summary>Lower case, no accents, letters and digits only, so "Bakács tér" and "bakacs ter" compare equal.</summary>
    private static string Normalize(string text)
    {
        var builder = new StringBuilder(text.Length);
        foreach (var c in text.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark)
            {
                continue;
            }

            builder.Append(char.IsLetterOrDigit(c) ? char.ToLowerInvariant(c) : ' ');
        }

        return string.Join(' ', builder.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries));
    }
}
