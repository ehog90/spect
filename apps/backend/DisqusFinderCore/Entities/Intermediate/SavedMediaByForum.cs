using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    public class SavedMediaByForum
    {
        private IEnumerable<Media> _savedMediae;
        public string Forum { get; set; }

        public IEnumerable<Media> SavedMediae
        {
            get => _savedMediae;
            set
            {
                foreach (var savedMedia in value)
                    savedMedia.Comments = savedMedia.Comments.OrderByDescending(x => x.CommentBody.Time);
                _savedMediae = value;
            }
        }
    }
}