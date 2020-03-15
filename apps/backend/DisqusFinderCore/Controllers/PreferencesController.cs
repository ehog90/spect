using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace DisqusFinderCore.Controllers
{
    [Route("/api/preferences")]
    public class PreferencesController : Controller
    {
        private IMongoDao _mongoDao;

        public PreferencesController(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        [HttpGet("")]
        public async Task<SpectPreference> GetPreference([FromQuery] string key)
        {
            return await _mongoDao.GetPreferenceAsync(key);
        }

        [HttpPut("")]
        public async Task SetPreference([FromQuery] string key, [FromQuery] string value)
        {
            await _mongoDao.SavePreferenceAsync(key, value);
        }
        
        [HttpGet("all")]
        public async Task<List<SpectPreference>> GetAllPreferences()
        {
            return await _mongoDao.GetAllPreferencesAsync();
        }
    }
}