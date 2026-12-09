using System.Collections.Generic;

namespace SpectBackend.Entities.RestRequests
{
    public class BulkDeleteMediaRequest
    {
        public List<string> MediaNames { get; init; }
    }
}