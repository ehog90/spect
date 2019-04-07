using System;
using System.Collections.Generic;
using System.Linq;
using DisqusFinderCore.Entities.Mongo;

namespace DisqusFinderCore.Entities.Intermediate
{
    
    [Obsolete]
    public class SavedMediaByForum
    {
        private IEnumerable<MediaWithComments> _savedMediae;
        public string Forum { get; set; }

        public IEnumerable<MediaWithComments> SavedMediae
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