using System.Threading.Tasks;

namespace SpectBackend.Interfaces
{
    /// <summary>Tells the other services that a watched forum changed, so they load the forums again.</summary>
    public interface IWatchedForumsNotifier
    {
        /// <summary>
        /// Publishes the forum's ID on <see cref="Constants.RedisChannels.WatchedForumsChanged"/>. A failure is logged,
        /// not thrown: the change itself is stored already.
        /// </summary>
        Task NotifyChangedAsync(string disqusId);
    }
}
