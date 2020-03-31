using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Interfaces
{
    public interface IPreferenceService
    {
        Task ChangePreferenceAsync(SpectPreference.PreferenceType preferenceType, string value);
        Task ChangeBinaricPreferenceAsync(SpectPreference.PreferenceType preferenceType, bool value);
        Task<SpectPreference> GetPreferenceAsync(SpectPreference.PreferenceType preferenceType);
        SpectPreference GetPreference(SpectPreference.PreferenceType preferenceType);
        Task<List<SpectPreference>> GetAllPreferencesAsync();
        Task<bool> GetBinaricPreferenceAsync(SpectPreference.PreferenceType preferenceType);
        bool GetBinaricPreference(SpectPreference.PreferenceType preferenceType);
    }
}