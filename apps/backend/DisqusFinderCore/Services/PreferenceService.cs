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

        public async Task ChangePreferenceAsync(string key, string value)
        {
            await _mongoDao.SavePreferenceAsync(key, value);
        }
        
        public async Task ChangeBinaricPreferenceAsync(string key, bool value)
        {
            await _mongoDao.SavePreferenceAsync(key, value ? "TRUE" : "FALSE");
        }
        
        public async Task<SpectPreference> GetPreferenceAsync(string key)
        {
           return await _mongoDao.GetPreferenceAsync(key);
        }
        
        public async Task<bool> GetBinaricPreferenceAsync(string key)
        {
            return (await _mongoDao.GetPreferenceAsync(key))?.Value == "TRUE";
        }

        public SpectPreference GetPreference(string key)
        {
            return _mongoDao.GetPreference(key);
        }
        
        public bool GetBinaricPreference(string key)
        {
            return _mongoDao.GetPreference(key)?.Value == "TRUE";
        }



        public async Task<List<SpectPreference>> GetAllPreferencesAsync()
        {
            return await _mongoDao.GetAllPreferencesAsync();
        }
    }
}
