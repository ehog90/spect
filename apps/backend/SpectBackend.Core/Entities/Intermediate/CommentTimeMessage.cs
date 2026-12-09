using System;

namespace SpectBackend.Entities.Intermediate
{
    /// <summary>Minimal comment projection (time and raw text) used for word-cloud counting.</summary>
    public sealed class CommentTimeMessage
    {
        public DateTime Time { get; set; }
        public string Raw { get; set; }
    }
}
