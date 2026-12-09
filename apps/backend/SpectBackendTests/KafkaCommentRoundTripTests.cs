using System;
using System.Text.Json;
using MongoDB.Bson;
using SpectBackend.Entities.Mongo;
using SpectBackend.Services;
using Xunit;

namespace SpectBackendTests
{
    public class KafkaCommentRoundTripTests
    {
        [Fact]
        public void CommentPublishedToCommentsTopicCanBeConsumed()
        {
            var comment = new Comment
            {
                Id = ObjectId.GenerateNewId(),
                ForumId = "eszhaz",
                CommentBody = new CommentBody
                {
                    DisqusId = "123",
                    Time = new DateTime(2026, 11, 25, 8, 0, 0, DateTimeKind.Utc),
                    Message = new MessageBody { Raw = "szia" },
                    Author = new AuthorBody { UserId = "42", UserName = "u", DisplayName = "U" }
                },
                ThreadBody = new ThreadBody { ThreadId = "7", Link = "https://example.com/t" }
            };

            var json = JsonSerializer.Serialize(comment, KafkaJson.Options);
            var result = JsonSerializer.Deserialize<Comment>(json, KafkaJson.Options);

            Assert.NotNull(result);
            Assert.Equal("eszhaz", result.ForumId);
            Assert.Equal("123", result.CommentBody.DisqusId);
            Assert.Equal("42", result.CommentBody.Author.UserId);
            Assert.Equal("szia", result.CommentBody.Message.Raw);
            Assert.Equal("7", result.ThreadBody.ThreadId);
        }
    }
}
