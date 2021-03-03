using Microsoft.AspNetCore.Mvc;
using SpectBackend.Interfaces;
using SpectBackend.Services;

namespace SpectBackend.Controllers
{
    [Route("/api/live-stream")]
    public class LiveStreamController : Controller
    {
        private readonly ILiveStreamService _liveStreamService;

        public LiveStreamController(ILiveStreamService liveStreamService)
        {
            _liveStreamService = liveStreamService;
        }


        [HttpGet("active")]
        public LiveStreamRuntimeStatistics GetActiveLiveStreams()
        {
            return _liveStreamService.GetRuntimeStatistics();
        }
    }
}