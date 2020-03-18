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
        private IPreferenceService _preferenceService;

        public PreferencesController(IPreferenceService preferenceService)
        {
            _preferenceService = preferenceService;
        }

        [HttpGet("")]
        public async Task<SpectPreference> GetPreference([FromQuery] string key)
        {
            return await _preferenceService.GetPreferenceAsync(key);
        }

        [HttpPut("")]
        public async Task SetPreference([FromQuery] string key, [FromQuery] string value)
        {
            await _preferenceService.ChangePreferenceAsync(key, value);
        }
        
        [HttpGet("all")]
        public async Task<List<SpectPreference>> GetAllPreferences()
        {
            var prefs = await _preferenceService.GetAllPreferencesAsync();
            return prefs;
        }
    }
}