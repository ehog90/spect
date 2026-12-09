using System;
using System.Collections.Generic;

namespace SpectBackend.Entities.Mongo
{
    public class RecentUserActivityUserEntry
    {
        public string UserId { get; set; }
        public DateTime LastTime { get; set; }

        public int Count { get; set; }
    }

    public class RecentUserActivity
    {
        public string ForumId { get; set; }
        public List<RecentUserActivityUserEntry> Activity { get; set; }
    }
}