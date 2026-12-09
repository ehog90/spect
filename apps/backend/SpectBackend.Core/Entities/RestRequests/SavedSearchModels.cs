using System;
using System.Collections.Generic;

namespace SpectBackend.Entities.RestRequests
{
    public class SavedSearchQuery
    {
        public List<string> Texts { get; set; } = new();

        public List<string> UserIds { get; set; } = new();

        public List<string> ForumIds { get; set; } = new();

        // "AND" or "OR".
        public string Op { get; set; }
    }

    public class SavedSearchCreateRequest
    {
        public string Name { get; set; }

        public SavedSearchQuery Query { get; set; }
    }

    public class SavedSearchResponse
    {
        public string Id { get; set; }

        public string Name { get; set; }

        public SavedSearchQuery Query { get; set; }

        public DateTime CreatedAt { get; set; }

        public DateTime? LastUsedAt { get; set; }

        public int UseCount { get; set; }
    }
}
