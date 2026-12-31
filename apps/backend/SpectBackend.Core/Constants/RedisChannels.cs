namespace SpectBackend.Constants
{
    public static class RedisChannels
    {
        /// <summary>Published by the API whenever a user is flagbotted or unflagbotted. Payload: "flagbot:{userId}" or "unflagbot:{userId}".</summary>
        public const string FlagbotChanged = "spect:flagbot-changed";

        /// <summary>
        /// Published by the API whenever a watched forum is created, edited, deleted, activated, deactivated or has an
        /// AI pipeline step switched. Payload: the forum's Disqus ID; it is only a signal, the forums are read from
        /// MongoDB.
        /// </summary>
        public const string WatchedForumsChanged = "spect:watched-forums-changed";
    }
}
