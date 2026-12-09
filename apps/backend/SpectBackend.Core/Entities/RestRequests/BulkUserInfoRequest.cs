using System.Collections.Generic;

namespace SpectBackend.Entities.RestRequests
{
    public class BulkUserInfoRequest
    {
        public IEnumerable<string> UserIds { get; init; }
    }
}