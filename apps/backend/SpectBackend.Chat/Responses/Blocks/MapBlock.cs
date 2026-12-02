namespace SpectBackend.Chat.Responses.Blocks;

/// <summary>
/// Asks the client to draw a map with markers: the places the user asked about ("Hol van Sal Rei?") or that the
/// analysed comments mention. The coordinates come from <c>geocode_place</c> (OpenStreetMap Nominatim); the client
/// loads the map tiles itself and the chat loads nothing more.
/// </summary>
/// <param name="Markers">The places to mark, 1-20, most relevant first.</param>
public sealed record MapBlock(IReadOnlyList<MapMarker> Markers)
{
    public const int MaxMarkers = 20;
}

/// <param name="Label">Short name of the place, as the user or the comment wrote it.</param>
/// <param name="Lat">Latitude in degrees (-90 to 90).</param>
/// <param name="Lon">Longitude in degrees (-180 to 180).</param>
/// <param name="Address">Full name of the place from the geocoder; null when not given.</param>
/// <param name="CommentId">Disqus ID of the comment that mentions the place; null when the user asked about the place directly.</param>
/// <param name="UserId">Disqus user ID of the comment's author; null when the user asked about the place directly.</param>
/// <param name="Approximate">True when the marker stands for a vague area or direction (for example "south of the Sahara"), not the exact place; the client should draw it as an area or a faded marker.</param>
/// <param name="Zoom">Suggested zoom level (3 country … 17 street), from the kind of place; null lets the client choose.</param>
public sealed record MapMarker(string Label, double Lat, double Lon, string? Address, string? CommentId, string? UserId, bool Approximate, int? Zoom);
