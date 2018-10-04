using MongoDB.Bson.Serialization.Attributes;

namespace DisqusFinderCore.Entities.Mongo
{
    [BsonIgnoreExtraElements]
    public class CommentWithMatch : Comment
    {
        [BsonElement("matchInfo")] public MatchInformation MatchInformation { get; set; }

        public static CommentWithMatch FromSavedComment(Comment comment,
            MatchInformation matchInformation)
        {
            return new CommentWithMatch
            {
                CommentBody = comment.CommentBody,
                ForumId = comment.ForumId,
                MatchInformation = matchInformation,
                ThreadBody = comment.ThreadBody,
                UnsavedMedia = comment.UnsavedMedia,
                Images = comment.Images
            };
        }
    }
}