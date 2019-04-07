using System;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Connections.Features;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/migration")]
    public class MigrationController : Controller
    {
        private readonly IMongoDao _mongoDao;
        private readonly IDisqusSchedulerService _disqusScheduler;
        private readonly IConfigService _configService;

        public MigrationController(IMongoDao mongoDao, IDisqusSchedulerService disqusScheduler, IConfigService configService)
        {
            _mongoDao = mongoDao;
            _disqusScheduler = disqusScheduler;
            _configService = configService;
        }

    
        [HttpGet("migrate-media-users")]
        public async Task TransformMediaUsers()
        {
            await _mongoDao.MigrateMedia();
        }
    }
}