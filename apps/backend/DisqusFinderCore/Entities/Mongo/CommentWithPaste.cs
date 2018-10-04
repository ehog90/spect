using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using Newtonsoft.Json;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class CommentWithPaste : Comment
    {
        public CommentWithPaste(Comment comment, ObjectId similarTo, double similarity)
        {
            SimilarTo = similarTo;
            Similarity = similarity;
            ForumId = comment.ForumId;
            CommentBody = comment.CommentBody;
            ThreadBody = comment.ThreadBody;
            UnsavedMedia = comment.UnsavedMedia;
            Images = comment.Images;
            Id = comment.Id;
        }

        [JsonIgnore]
        [BsonElement("similarTo")]
        public ObjectId SimilarTo { get; set; }

        [BsonElement("similarity")] public double Similarity { get; set; }
    }
}