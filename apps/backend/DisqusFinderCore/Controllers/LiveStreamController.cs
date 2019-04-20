using System.Collections.Generic;
using DisqusFinderCore.Interfaces;
using DisqusFinderCore.Services;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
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