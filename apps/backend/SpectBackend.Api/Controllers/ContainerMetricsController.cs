using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    /// <summary>Resource metric history of the Docker containers, grouped by service and replica.</summary>
    [Route("/api/container-metrics")]
    public class ContainerMetricsController : Controller
    {
        public const int MaxHours = 168;
        public const int MaxPointsPerSeries = 500;
        private const int CollectionIntervalSeconds = 30;

        private readonly IMongoDao _mongoDao;
        private readonly TimeProvider _timeProvider;

        public ContainerMetricsController(IMongoDao mongoDao, TimeProvider timeProvider)
        {
            _mongoDao = mongoDao;
            _timeProvider = timeProvider;
        }

        /// <summary>
        /// Returns the last <paramref name="hours"/> hours of metrics as <c>services[] → replicas[] → points[]</c>,
        /// points oldest first. Long ranges are down-sampled server-side (gauges averaged, counters = last value).
        /// </summary>
        /// <param name="hours">History length, 1–168 (default 1).</param>
        /// <param name="serviceName">Optional: only this Compose service.</param>
        /// <param name="resolutionSeconds">Optional bucket size in seconds (min 30). Default: the smallest that keeps
        /// every replica at ≤ 500 points.</param>
        [HttpGet("history")]
        [ResponseCache(Duration = 15, Location = ResponseCacheLocation.Any)]
        public async Task<ActionResult<ContainerMetricsHistory>> GetHistory(CancellationToken cancellationToken,
            [FromQuery] int hours = 1, [FromQuery] string serviceName = null,
            [FromQuery] int? resolutionSeconds = null)
        {
            if (hours is < 1 or > MaxHours)
            {
                return BadRequest($"hours must be between 1 and {MaxHours}.");
            }

            if (resolutionSeconds is < CollectionIntervalSeconds)
            {
                return BadRequest($"resolutionSeconds must be at least {CollectionIntervalSeconds}.");
            }

            var to = _timeProvider.GetUtcNow().UtcDateTime;
            var from = to.AddHours(-hours);
            var resolution = resolutionSeconds ?? Math.Max(CollectionIntervalSeconds,
                (int)Math.Ceiling(hours * 3600d / MaxPointsPerSeries / CollectionIntervalSeconds) *
                CollectionIntervalSeconds);

            var services = await _mongoDao.GetContainerMetricsAsync(from, to, resolution, serviceName,
                cancellationToken);
            return Ok(new ContainerMetricsHistory(from, to, resolution, services));
        }
    }
}
