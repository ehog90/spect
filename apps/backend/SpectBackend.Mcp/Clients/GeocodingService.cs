namespace SpectBackend.Mcp.Clients;

/// <summary>
/// Geocoding with Photon first (parallel, fast) and Nominatim as the fallback (one request per second) for a place
/// Photon does not find or when Photon fails.
/// </summary>
public sealed class GeocodingService(PhotonClient photon, NominatimClient nominatim, ILogger<GeocodingService> logger)
{
    // After a Photon failure it is skipped for a minute, so a down service costs no failed request per place.
    private static long _photonDownUntil;

    public async Task<IReadOnlyList<GeocodeResult>> SearchAsync(string query, string? countryCodes, string? language,
        int limit, CancellationToken cancellationToken)
    {
        if (DateTime.UtcNow.Ticks >= Interlocked.Read(ref _photonDownUntil))
        {
            try
            {
                var found = await photon.SearchAsync(query, countryCodes, language, limit, cancellationToken);
                if (found.Count > 0)
                {
                    return found;
                }
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                Interlocked.Exchange(ref _photonDownUntil, DateTime.UtcNow.AddMinutes(1).Ticks);
                logger.LogWarning(exception, "Photon failed; using Nominatim for a minute");
            }
        }

        return await nominatim.SearchAsync(query, countryCodes, language, limit, cancellationToken);
    }
}
