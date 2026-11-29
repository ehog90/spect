using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace SpectBackend.Mcp.Clients;

/// <summary>
/// Client for the spect-comment-broker backfill routes (base address from <c>COMMENT_BROKER_URL</c>). The UI reaches
/// the same route as <c>/api/backfill</c> through its Caddy, which rewrites it to <c>/backfill/backfill</c>.
/// </summary>
public sealed class CommentBrokerApiClient(HttpClient httpClient)
{
    private static readonly JsonSerializerOptions JsonOptions = JsonSerializerOptions.Web;

    /// <summary>Starts a comment backfill and returns as soon as the broker accepted it.</summary>
    /// <exception cref="InvalidOperationException">A backfill is already running, or the broker refused the request.</exception>
    public async Task<CommentBackfillStarted> StartBackfillAsync(int hours, CancellationToken cancellationToken)
    {
        var url = $"backfill/backfill?hours={hours.ToString(CultureInfo.InvariantCulture)}";
        using var response = await httpClient.GetAsync(url, cancellationToken);
        if (response.StatusCode == HttpStatusCode.Conflict)
        {
            throw new InvalidOperationException(
                "A comment backfill is already running, so a new one was not started. Try again when it has finished.");
        }

        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            throw new InvalidOperationException(
                $"The comment broker returned {(int)response.StatusCode} for {url}: {body}");
        }

        return await response.Content.ReadFromJsonAsync<CommentBackfillStarted>(JsonOptions, cancellationToken)
               ?? throw new InvalidOperationException("The comment broker returned an empty response.");
    }
}

/// <summary>The broker's <c>BackfillStarted</c> response.</summary>
public sealed class CommentBackfillStarted
{
    public string BackfillId { get; set; } = string.Empty;
    public DateTime StartTime { get; set; }

    /// <summary>Oldest comment time the run covers. The broker caps the look-back at its comment cache window.</summary>
    public DateTime EarliestTime { get; set; }
}
