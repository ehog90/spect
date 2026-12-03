using System.ComponentModel;
using ModelContextProtocol.Server;
using SpectBackend.Mcp.Clients;

namespace SpectBackend.Mcp.Tools;

[McpServerToolType]
public sealed class GeocodingTools(GeocodingService geocoder)
{
    [McpServerTool(Name = "geocode_place", UseStructuredContent = true, Title = "Find the coordinates of a place",
         ReadOnly = true, Idempotent = true, Destructive = false, OpenWorld = true),
     Description("Forward geocoding with OpenStreetMap data (Photon, Nominatim as fallback): turn a place name or address (a city, a street, a square, \"Bakács tér, Budapest\") into latitude and longitude, best match first, as a short name, latitude, longitude and the kind of place. " +
                 "Countries and regions are valid queries too (\"Cuba\"). " +
                 "Use it when the user asks where a place is, and when comments the user asked you to analyse mention where someone was or is. " +
                 "The geocoder knows the local and English names, not Hungarian exonyms or descriptions: when a query returns nothing, retry with the local or English name (Dolomitok -> \"Dolomiti\" or \"Dolomites\", Bécs -> \"Wien\"), at most two retries. " +
                 "It cannot find directions or vague areas (\"Szaharától délre\", \"a Balaton környékén\"): geocode the nearest named region instead (Sahel, Africa; Balaton) and mark that marker approximate in show_results. " +
                 "Always put the city or country into the query when you know it (\"Beller Imre utca, Budapest\"), because a bare street name matches many places. " +
                 "Geocode only the places that matter and do not repeat a query. " +
                 "When the place comes from a comment, always pass that comment's commentId. " +
                 "To show the places on a map, pass the lat and lon you got to show_results (maps field); never invent coordinates.")]
    public async Task<IReadOnlyList<GeocodeResult>> GeocodePlace(
        [Description("Place name or address, with the city or country when known, for example \"Bakács tér, Budapest\" or \"Sal Rei, Cabo Verde\".")] string query,
        [Description("Comma-separated ISO 3166-1 alpha-2 country codes to restrict the search to, for example hu or hu,sk. Omit when the country is not known.")] string? countryCodes = null,
        [Description("Language of the returned names as a BCP 47 tag, for example hu. Default hu.")] string? language = null,
        [Description("Maximum number of matches (1-5, default 3).")] int limit = 3,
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
     Description("Like geocode_place for up to 10 places in ONE call, which is much cheaper than one call per place. Use it whenever there is more than one place, for example for the places named in the comments you analyse. " +
                 "Each place gets its best match only (add more places with other queries instead); the chat returns only the commentId, lat, lon and type of each place, and for a place not found found:false with its query. Put the city or country into every query, and retry the places with no match under their local or English name in one more call. " +
                 "Every place needs the commentId of the comment that names it (it is echoed back and the chat ties it to the place, and takes the author from it); for a place the user asks about directly, with no comment, use geocode_place. " +
                 "The places are looked up in parallel, so 10 places take a couple of seconds. Never invent coordinates.")]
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
        // Photon answers in parallel (the client limits it to 4 at once); a place it cannot find falls back to the
        // one-per-second Nominatim, which serialises itself.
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
