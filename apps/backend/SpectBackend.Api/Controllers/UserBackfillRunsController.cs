using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using SpectBackend.Interfaces;

namespace SpectBackend.Controllers
{
    [Route("/api/outdated-users-snapshots")]
    public class UserBackfillRunsController : Controller
    {
        private readonly IMongoDao _mongoDao;

        public UserBackfillRunsController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("")]
        public async Task<ActionResult<IEnumerable<UserBackfillRun>>> GetSnapshots(
            CancellationToken cancellationToken,
            [FromQuery] string status = null,
            [FromQuery] string jobId = null,
            [FromQuery] int limit = 50,
            [FromQuery] int offset = 0)
        {
            if (status != null && !UserBackfillRun.ValidStatuses.Contains(status))
            {
                return new BadRequestObjectResult(
                    "status must be one of: pending, counting, in_progress, completed, failed, cancelled.");
            }
            if (limit < 1 || limit > 200)
            {
                return new BadRequestObjectResult("limit must be between 1 and 200.");
            }
            if (offset < 0)
            {
                return new BadRequestObjectResult("offset must be 0 or greater.");
            }

            var result = await _mongoDao.GetOutdatedUsersSnapshotsAsync(cancellationToken, status, jobId, limit,
                offset);
            return new OkObjectResult(result);
        }

        [HttpGet("{snapshotId}")]
        public async Task<ActionResult<UserBackfillRun>> GetSnapshot([FromRoute] string snapshotId,
            CancellationToken cancellationToken)
        {
            var result = await _mongoDao.GetOutdatedUsersSnapshotAsync(cancellationToken, snapshotId);
            if (result == null)
            {
                return new NotFoundResult();
            }

            return new OkObjectResult(result);
        }

        [HttpGet("highcharts")]
        public async Task<ActionResult<HighchartsOutdatedUsersChart>> GetChart(CancellationToken cancellationToken,
            [FromQuery] string status = null,
            [FromQuery] string jobId = null,
            [FromQuery] int limit = 50)
        {
            if (status != null && !UserBackfillRun.ValidStatuses.Contains(status))
            {
                return new BadRequestObjectResult(
                    "status must be one of: pending, counting, in_progress, completed, failed, cancelled.");
            }
            if (limit < 1 || limit > 200)
            {
                return new BadRequestObjectResult("limit must be between 1 and 200.");
            }

            // The DAO returns the newest snapshots first. The chart orders them by createdAt ascending.
            var snapshots = await _mongoDao.GetOutdatedUsersSnapshotsAsync(cancellationToken, status, jobId, limit, 0);
            return new OkObjectResult(new HighchartsOutdatedUsersChart(snapshots));
        }
    }
}
