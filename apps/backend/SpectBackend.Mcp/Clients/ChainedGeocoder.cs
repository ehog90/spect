namespace SpectBackend.Mcp.Clients;

/// <summary>
/// Tries the geocoders in the order of precedence (the <c>GEOCODERS</c> environment variable): the first one that
/// finds the place wins. The next geocoder is used when one fails (an exception, for example the service is down) or
/// finds nothing. After a failure a geocoder is skipped for a minute, so a service that is down costs no failed
/// request per place. When every geocoder fails, the last failure is thrown; when none fails but none finds the
/// place, the result is empty.
/// </summary>
public sealed class ChainedGeocoder(IReadOnlyList<IGeocoder> geocoders, ILogger<ChainedGeocoder> logger) : IGeocoder
{
    private static readonly TimeSpan DownFor = TimeSpan.FromMinutes(1);

    // Name -> UTC ticks until which the geocoder is skipped. Static, because the chain is created per request.
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, long> DownUntil = new();

    public string Name => string.Join(',', geocoders.Select(g => g.Name));

    public async Task<IReadOnlyList<GeocodeResult>> SearchAsync(string query, string? countryCodes, string? language,
        int limit, CancellationToken cancellationToken)
    {
        Exception? lastFailure = null;
        var tried = false;
        for (var i = 0; i < geocoders.Count; i++)
        {
            var geocoder = geocoders[i];
            var isLast = i == geocoders.Count - 1;
            // A geocoder that failed a moment ago is skipped, unless it is the only one left to try.
            if (!(isLast && !tried) && DownUntil.TryGetValue(geocoder.Name, out var until) && DateTime.UtcNow.Ticks < until)
            {
                continue;
            }

            tried = true;
            try
            {
                var found = await geocoder.SearchAsync(query, countryCodes, language, limit, cancellationToken);
                if (found.Count > 0)
                {
                    return found;
                }
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                lastFailure = exception;
                DownUntil[geocoder.Name] = DateTime.UtcNow.Add(DownFor).Ticks;
                logger.LogWarning(exception, "Geocoder {Geocoder} failed; skipped for a minute", geocoder.Name);
            }
        }

        if (lastFailure is not null)
        {
            throw lastFailure;
        }

        return [];
    }
}
