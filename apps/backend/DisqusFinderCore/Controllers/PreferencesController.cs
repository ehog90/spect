using System;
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
        public async Task<SpectPreference> GetPreference([FromQuery] SpectPreference.PreferenceType preferenceType)
        {
            return await _preferenceService.GetPreferenceAsync(preferenceType);
        }

        [HttpPut("")]
        public async Task SetPreference([FromQuery] SpectPreference.PreferenceType preferenceType,
            [FromQuery] string value)
        {
            await _preferenceService.ChangePreferenceAsync(preferenceType, value);
        }

        [HttpPut("binaric")]
        public async Task SetPreference([FromQuery] SpectPreference.PreferenceType preferenceType,
            [FromQuery] bool value)
        {
            await _preferenceService.ChangeBinaricPreferenceAsync(preferenceType, value);
        }

        [HttpGet("all")]
        public async Task<List<SpectPreference>> GetAllPreferences()
        {
            var prefs = await _preferenceService.GetAllPreferencesAsync();
            return prefs;
        }

        [HttpGet("possible")]
        public string[] GetPossiblePreferences()
        {
            return Enum.GetNames(typeof(SpectPreference.PreferenceType));
        }
    }
}