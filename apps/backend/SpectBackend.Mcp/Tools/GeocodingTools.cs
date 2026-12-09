using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class GeocodingTools(IGeocoder geocoder)
{
    [McpServerTool(Name = "geocode_place", UseStructuredContent = true, Title = "Find the coordinates of a place",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = true),
     Description("Place name or address (\"Bakács tér, Budapest\", \"Cuba\") to latitude and longitude, best match first, with a short name and the kind of place. " +
                 "Use it when the user asks where a place is, or when analysed comments mention a place; pass the comment's commentId then. " +
                 "Always add the city or country to the query when known, because a bare street name matches many places. " +
                 "It knows local and English names, not Hungarian exonyms or vague areas: when nothing is found retry with the local or English name (Dolomitok -> \"Dolomiti\", Bécs -> \"Wien\") at most twice; for a vague area (\"a Balaton környékén\") geocode the nearest named region and mark the marker approximate. " +
                 "Give only the matches you need (limit 1 by default, ask for more only when the place is ambiguous) and do not repeat a query. " +
                 "To show places on a map pass the lat and lon to show_results (maps); never invent coordinates.")]
    public async Task<IReadOnlyList<GeocodeResult>> GeocodePlace(
        [Description("Place name or address, with the city or country when known, for example \"Bakács tér, Budapest\" or \"Sal Rei, Cabo Verde\".")] string query,
        [Description("Comma-separated ISO 3166-1 alpha-2 country codes to restrict the search to, for example hu or hu,sk. Omit when the country is not known.")] string? countryCodes = null,
        [Description("Language of the returned names as a BCP 47 tag, for example hu. Default hu.")] string? language = null,
        [Description("Maximum number of matches (1-5, default 1; more only for an ambiguous place).")] int limit = 1,
        [Description("When the place comes from a comment you analyse: its Disqus comment ID (DisqusId). Not used for the search; the chat uses it to tie the place to the comment, so always give it then.")] string? commentId = null,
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

        return await geocoder.SearchAsync(text, countryCodes?.Trim().ToLowerInvariant(),
            string.IsNullOrWhiteSpace(language) ? "hu" : language.Trim(), Math.Clamp(limit, 1, 5), cancellationToken);
    }

    private const int MaxBatch = 10;

    [McpServerTool(Name = "geocode_places", UseStructuredContent = true, Title = "Find the coordinates of several places",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = true),
     Description("Like geocode_place for up to 10 places in ONE call (cheaper than one call per place), best match only. " +
                 "Put the city or country into every query; retry places with no match under their local or English name in one more call. " +
                 "Every place needs the commentId of the comment that names it (echoed back); for a place with no comment use geocode_place. " +
                 "Never invent coordinates.")]
    public async Task<IReadOnlyList<PlaceMatch>> GeocodePlaces(
        [Description("The places to look up, 1-10.")] PlaceQuery[] places,
        [Description("Language of the returned names as a BCP 47 tag. Default hu.")] string? language = null,
        CancellationToken cancellationToken = default)
    {
        if (places is null || places.Length == 0)
        {
            throw new ArgumentException("places is required: give 1-10 places with a query each.");
        }

        var lang = string.IsNullOrWhiteSpace(language) ? "hu" : language.Trim();
        // The geocoders decide how the calls run: Photon answers in parallel; a place it cannot find or a Photon failure
        // falls back to Nominatim, which serialises its calls (one request per second).
        var tasks = places.Take(MaxBatch).Select(async place =>
        {
            var text = place.Query?.Trim() ?? string.Empty;
            IReadOnlyList<GeocodeResult> matches = [];
            if (text.Length is > 0 and <= 200)
            {
                matches = await geocoder.SearchAsync(text, place.CountryCodes?.Trim().ToLowerInvariant(), lang, 1,
                    cancellationToken);
            }

            return new PlaceMatch(text, place.CommentId, matches.FirstOrDefault());
        });
        return await Task.WhenAll(tasks);
    }
}

[Description("A place to look up.")]
public sealed record PlaceQuery(
    [property: Description("Place name or address with the city or country, for example \"Bakács tér, Budapest\".")] string Query,
    [property: Description("Disqus comment ID (DisqusId) of the comment that names the place. Always required.")] string CommentId,
    [property: Description("Comma-separated ISO 3166-1 alpha-2 country codes to restrict the search to, for example hu. Omit when not known.")] string? CountryCodes = null);

[Description("The best match of one place of a geocode_places call.")]
public sealed record PlaceMatch(
    [property: Description("The query, as sent.")] string Query,
    [property: Description("commentId of the query, echoed.")] string CommentId,
    [property: Description("The best match; null when the place was not found (retry it under its local or English name).")] GeocodeResult? Match);
