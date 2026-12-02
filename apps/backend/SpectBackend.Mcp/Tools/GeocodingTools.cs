using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class GeocodingTools(NominatimClient nominatim)
{
    [McpServerTool(Name = "geocode_place", UseStructuredContent = true, Title = "Find the coordinates of a place",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = true),
     Description("Forward geocoding with OpenStreetMap Nominatim: turn a place name or address (a city, a street, a square, \"Bakács tér, Budapest\") into latitude and longitude, best match first, as a short name, latitude, longitude and the kind of place. " +
                 "Countries and regions are valid queries too (\"Cuba\"). " +
                 "Use it when the user asks where a place is, and when comments the user asked you to analyse mention where someone was or is. " +
                 "The geocoder knows the local and English names, not Hungarian exonyms or descriptions: when a query returns nothing, retry with the local or English name (Dolomitok -> \"Dolomiti\" or \"Dolomites\", Bécs -> \"Wien\"), at most two retries. " +
                 "It cannot find directions or vague areas (\"Szaharától délre\", \"a Balaton környékén\"): geocode the nearest named region instead (Sahel, Africa; Balaton) and mark that marker approximate in show_results. " +
                 "Always put the city or country into the query when you know it (\"Beller Imre utca, Budapest\"), because a bare street name matches many places. " +
                 "Calls are slow (about a second each, cached) and limited to one per second, so geocode only the places that matter and do not repeat a query. " +
                 "To show the places on a map, pass the lat and lon you got to show_results (maps field); never invent coordinates.")]
    public async Task<IReadOnlyList<GeocodeResult>> GeocodePlace(
        [Description("Place name or address, with the city or country when known, for example \"Bakács tér, Budapest\" or \"Sal Rei, Cabo Verde\".")] string query,
        [Description("Comma-separated ISO 3166-1 alpha-2 country codes to restrict the search to, for example hu or hu,sk. Omit when the country is not known.")] string? countryCodes = null,
        [Description("Language of the returned names as a BCP 47 tag, for example hu. Default hu.")] string? language = null,
        [Description("Maximum number of matches (1-5, default 3).")] int limit = 3,
        CancellationToken cancellationToken = default)
    {
        var text = query?.Trim() ?? string.Empty;
        if (text.Length == 0)
        {
            throw new ArgumentException("query is required, for example \"Bakács tér, Budapest\".");
        }

        if (text.Length > 200)
        {
            throw new ArgumentException("query is too long: give a place name or an address.");
        }

        return await nominatim.SearchAsync(text, countryCodes?.Trim().ToLowerInvariant(),
            string.IsNullOrWhiteSpace(language) ? "hu" : language.Trim(), Math.Clamp(limit, 1, 5), cancellationToken);
    }
}
