namespace SpectBackend.Constants
{
    public static class RedisChannels
    {
        /// <summary>Published by the API whenever a user is flagbotted or unflagbotted. Payload: "flagbot:{userId}" or "unflagbot:{userId}".</summary>
        public const string FlagbotChanged = "spect:flagbot-changed";
    }
}
