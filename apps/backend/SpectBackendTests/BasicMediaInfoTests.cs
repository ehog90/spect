using System;
using System.Linq;
using System.Text.Json;
using SpectBackend.Entities.Intermediate;
using SpectBackend.Entities.Mongo;
using SpectBackend.Entities.RestRequests;
using Xunit;

namespace SpectBackendTests
{
    public class BasicMediaInfoTests
    {
        [Fact]
        public void FromMediaObjectCountsCommentsAndKeepsFirstLatestCommentOnTies()
        {
            var latestTime = new DateTime(2026, 1, 2, 3, 4, 5, DateTimeKind.Utc);
            var firstLatestComment = CreateComment(latestTime, "first");
            var media = new MediaWithComments
            {
                Comments = new[]
                {
                    CreateComment(latestTime.AddDays(-1), "old"),
                    firstLatestComment,
                    CreateComment(latestTime, "second")
                }
            };

            var result = BasicMediaInfo.FromMediaObject(media);

            Assert.Equal(3, result.CommentsCount);
            Assert.Equal("first", result.LastUserId);
        }

        [Fact]
        public void BulkUserInfoRequestDeserializesIntoInitOnlyProperty()
        {
            var request = JsonSerializer.Deserialize<BulkUserInfoRequest>(
                "{\"userIds\":[\"user-1\"]}", new JsonSerializerOptions(JsonSerializerDefaults.Web));

            Assert.Equal("user-1", request.UserIds.Single());
        }

        private static Comment CreateComment(DateTime time, string userId) => new()
        {
            CommentBody = new CommentBody
            {
                Time = time,
                Author = new AuthorBody { UserId = userId, UserName = userId }
            }
        };
    }
}