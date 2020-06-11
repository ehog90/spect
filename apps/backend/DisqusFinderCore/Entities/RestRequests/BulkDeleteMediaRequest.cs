using System.Collections.Generic;

namespace DisqusFinderCore.Entities.RestRequests
{
    public class BulkDeleteMediaRequest
    {
        public List<string> MediaNames { get; set; }
    }
}