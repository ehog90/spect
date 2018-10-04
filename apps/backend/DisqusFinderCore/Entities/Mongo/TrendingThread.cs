using System.Collections.Generic;
using System.Linq;
using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class TrendingThread
    {
        private int _commentCount;
        private IEnumerable<Comment> _comments;

        [BsonIgnore] public int CommentCount => _commentCount;


        [BsonElement("comments")]
        public IEnumerable<Comment> Comments
        {
            get => _comments;
            set
            {
                _comments = value;
                if (value != null)
                {
                    _commentCount = _comments.Count();
                }

            }
        }

        [BsonElement("threadAndForum")] public ThreadAndForum ThreadAndForum { get; set; }
    }

    [BsonIgnoreExtraElements]
    public class ThreadAndForum
    {
        [BsonElement("forum")] public string ForumId { get; set; }

        [BsonElement("thread")] public ThreadBody ThreadBody { get; set; }
    }
}