using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;
using DisqusFinderCore.Interfaces;

namespace DisqusFinderCore.Services
{
    public class PreferenceService : IPreferenceService
    {
        private readonly IMongoDao _mongoDao;

        public PreferenceService(IMongoDao mongoDao)
        {
            _mongoDao = mongoDao;
        }

        public async Task ChangePreferenceAsync(SpectPreference.PreferenceType preferenceType, string value)
        {
            await _mongoDao.SavePreferenceAsync(preferenceType, value);
        }

        public async Task ChangeBinaricPreferenceAsync(SpectPreference.PreferenceType preferenceType, bool value)
        {
            await _mongoDao.SavePreferenceAsync(preferenceType, value ? "TRUE" : "FALSE");
        }

        public async Task<SpectPreference> GetPreferenceAsync(SpectPreference.PreferenceType preferenceType)
        {
            return await _mongoDao.GetPreferenceAsync(preferenceType);
        }

        public async Task<bool> GetBinaricPreferenceAsync(SpectPreference.PreferenceType preferenceType)
        {
            return (await _mongoDao.GetPreferenceAsync(preferenceType))?.Value == "TRUE";
        }

        public SpectPreference GetPreference(SpectPreference.PreferenceType preferenceType)
        {
            return _mongoDao.GetPreference(preferenceType);
        }

        public bool GetBinaricPreference(SpectPreference.PreferenceType preferenceType)
        {
            return _mongoDao.GetPreference(preferenceType)?.Value == "TRUE";
        }


        public async Task<List<SpectPreference>> GetAllPreferencesAsync()
        {
            return await _mongoDao.GetAllPreferencesAsync();
        }
    }
}