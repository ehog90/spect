using System.Collections.Generic;

namespace SpectBackend.Entities.Mongo
{
    public class CommentWithPastes
    {
        public Comment OriginalComment;
        public IEnumerable<CommentWithPaste> SimilarComments;
    }
}