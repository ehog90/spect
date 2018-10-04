using System.Collections.Generic;

namespace DisqusFinderCore.Entities.RestRequests
{
    public class BulkUserInfoRequest
    {
        public IEnumerable<string> UserIds { get; set; }
    }
}