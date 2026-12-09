using System.Net.Http.Json;
using System.Text.Json;
using SpectBackend.ContainerMonitor.Models;

namespace SpectBackend.ContainerMonitor;

public class DockerProxyClient
{
    // SnakeCaseLower converts C# PascalCase to snake_case (cpu_stats, rx_bytes, …).
    // CaseInsensitive handles Docker's PascalCase container-list fields (Id, Names, Labels, …).
    private static readonly JsonSerializerOptions _jsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        PropertyNameCaseInsensitive = true
    };

    private readonly HttpClient _http;
    private readonly ILogger<DockerProxyClient> _logger;
    private readonly string _containersUrl;

    public DockerProxyClient(HttpClient http, ILogger<DockerProxyClient> logger)
    {
        _http = http;
        _logger = logger;

        var project = Environment.GetEnvironmentVariable("COMPOSE_PROJECT");
        if (!string.IsNullOrWhiteSpace(project))
        {
            var filter = JsonSerializer.Serialize(new { label = new[] { $"com.docker.compose.project={project}" } });
            _containersUrl = $"/containers/json?filters={Uri.EscapeDataString(filter)}";
            _logger.LogInformation("Scoped to Compose project: {Project}", project);
        }
        else
        {
            _containersUrl = "/containers/json";
            _logger.LogInformation("No COMPOSE_PROJECT set — monitoring all containers on the host");
        }
    }

    public async Task<List<ContainerInfo>> GetRunningContainersAsync(CancellationToken ct)
    {
        var containers = await _http.GetFromJsonAsync<List<ContainerInfo>>(_containersUrl, _jsonOptions, ct);
        return containers ?? [];
    }

    /// <summary>
    /// Returns a single-shot stats snapshot for the given container.
    /// The Docker daemon blocks until one stats sample is ready, so this call
    /// can take up to ~1 second per container.
    /// </summary>
    public async Task<ContainerStats?> GetContainerStatsAsync(string containerId, CancellationToken ct)
    {
        try
        {
            return await _http.GetFromJsonAsync<ContainerStats>(
                $"/containers/{containerId}/stats?stream=false", _jsonOptions, ct);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to get stats for container {ContainerId}", containerId[..12]);
            return null;
        }
    }
}

