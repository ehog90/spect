using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IPreferenceService
    {
        Task ChangePreferenceAsync(string key, string value);
        Task ChangeBinaricPreferenceAsync(string key, bool value);
        Task<SpectPreference> GetPreferenceAsync(string key);
        SpectPreference GetPreference(string key);
        Task<List<SpectPreference>> GetAllPreferencesAsync();
        Task<bool> GetBinaricPreferenceAsync(string key);
        bool GetBinaricPreference(string key);
    }
}