using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using SpectBackend.Interfaces;
using SpectBackend.Utils;

namespace SpectBackend.Controllers
{
    /// <summary>Manages the Disqus robot (bot) accounts used for moderation tasks.</summary>
    [Route("/api/robots")]
    public class RobotsController : Controller
    {
        private readonly IUserWorkerClient _userWorker;

        public RobotsController(IUserWorkerClient userWorker)
        {
            _userWorker = userWorker;
        }

        /// <summary>Returns all configured robot accounts.</summary>
        [HttpGet("")]
        public async Task<IActionResult> GetAllRobots(CancellationToken cancellationToken)
        {
            using var response = await _userWorker.SendAsync(HttpMethod.Get, "robots", cancellationToken);
            return await response.ToActionResultAsync(cancellationToken);
        }


        /// <summary>Registers a new robot account with the given Disqus API credentials.</summary>
        /// <param name="apiKey">Disqus API key.</param>
        /// <param name="accessToken">Disqus OAuth access token.</param>
        /// <param name="secret">Disqus API secret.</param>
        /// <param name="notes">Human-readable notes describing this robot.</param>
        [HttpPost("")]
        public async Task<IActionResult> AddNewRobot(CancellationToken cancellationToken,
            [FromQuery] string apiKey, [FromQuery] string accessToken, [FromQuery] string secret,
            [FromQuery] string notes)
        {
            var query = QueryString.Create(new Dictionary<string, string?>
            {
                ["apiKey"] = apiKey,
                ["accessToken"] = accessToken,
                ["secret"] = secret,
                ["notes"] = notes
            }.Where(parameter => parameter.Value is not null));
            using var response = await _userWorker.SendAsync(HttpMethod.Post, "robots" + query, cancellationToken);
            return await response.ToActionResultAsync(cancellationToken);
        }

        /// <summary>Removes a robot account identified by its API key.</summary>
        /// <param name="apiKey">Disqus API key of the robot to remove.</param>
        [HttpDelete("")]
        public async Task<IActionResult> RemoveRobot(CancellationToken cancellationToken,
            [FromQuery] string apiKey)
        {
            var query = QueryString.Create("apiKey", apiKey);
            using var response = await _userWorker.SendAsync(HttpMethod.Delete, "robots" + query, cancellationToken);
            return await response.ToActionResultAsync(cancellationToken);
        }
    }
}