using System.Collections.Generic;

namespace SpectBackend.Entities.RestRequests
{
    /// <summary>Body of <c>POST /api/comments/by-ids</c>.</summary>
    public class BulkCommentsRequest
    {
        /// <summary>Disqus comment IDs (<c>commentBody.disqusId</c>).</summary>
        public IEnumerable<string> CommentIds { get; init; }
    }
}
