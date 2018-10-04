using DisqusFinderCore.Entities.Intermediate;

namespace DisqusFinderCore.Interfaces
{
    public interface IEnrichedDataService
    {
        UserActivity GetActivityForUser(string userId, string ianaTimeZoneId);
    }
}