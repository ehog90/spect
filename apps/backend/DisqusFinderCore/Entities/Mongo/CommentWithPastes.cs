using System.Collections.Generic;

namespace DisqusFinderCore.Entities.Mongo
{
    public class CommentWithPastes
    {
        public Comment OriginalComment;
        public IEnumerable<CommentWithPaste> SimilarComments;
    }
}