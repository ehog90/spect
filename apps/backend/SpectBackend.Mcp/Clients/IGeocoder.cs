namespace SpectBackend.Mcp.Clients;

/// <summary>
/// A forward geocoder: turns a place name or address into coordinates. The MCP tools only know this interface; the
/// implementations and their precedence are chosen at start by the <c>GEOCODERS</c> environment variable (see
/// Program.cs), and <see cref="ChainedGeocoder"/> tries them in that order. To add another geocoder, implement this
/// interface, register it in the <c>switch</c> in Program.cs under a new name, and put the name into <c>GEOCODERS</c>.
/// </summary>
public interface IGeocoder
{
    /// <summary>The name the geocoder is selected by in <c>GEOCODERS</c>, for example <c>nominatim</c>.</summary>
    string Name { get; }

    /// <summary>
    /// Finds up to <paramref name="limit"/> matches, best first. An empty list means not found; an exception means
    /// the service is unavailable.
    /// </summary>
    /// <param name="query">Place name or address.</param>
    /// <param name="countryCodes">Comma-separated ISO 3166-1 alpha-2 codes to restrict the search to, or null.</param>
    /// <param name="language">BCP 47 tag of the language of the returned names, or null.</param>
    /// <param name="limit">Maximum number of matches.</param>
    Task<IReadOnlyList<GeocodeResult>> SearchAsync(string query, string? countryCodes, string? language, int limit,
        CancellationToken cancellationToken);
}

/// <param name="DisplayName">Short name of the place: the first two parts of the OpenStreetMap name and the country.</param>
/// <param name="Lat">Latitude in degrees (WGS84), 4 decimals.</param>
/// <param name="Lon">Longitude in degrees (WGS84), 4 decimals.</param>
/// <param name="Type">OSM type, for example <c>residential</c>, <c>town</c>, <c>city</c>; tells a street from a city.</param>
public sealed record GeocodeResult(string DisplayName, double Lat, double Lon, string? Type);
